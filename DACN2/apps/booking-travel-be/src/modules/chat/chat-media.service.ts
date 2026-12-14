import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { storageClientOptions } from '../../infrastructure/storage/s3-client';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ChatService } from './chat.service';
import type { ReserveChatAttachmentDto } from './dto/chat-attachment.dto';

const UPLOAD_TTL = 300;
const READ_TTL = 120;

export function matchesMime(bytes: Buffer, mime: string) {
  switch (mime) {
    case 'image/jpeg':
      return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    case 'image/png':
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case 'image/webp':
      return (
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP'
      );
    case 'application/pdf':
      return bytes.toString('ascii', 0, 5) === '%PDF-';
    default:
      return false;
  }
}

@Injectable()
export class ChatMediaService {
  private readonly client?: S3Client;
  private readonly bucket?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    config: ConfigService,
  ) {
    const endpoint = config.get<string>('storage.endpoint');
    const accessKeyId = config.get<string>('storage.accessKeyId');
    const secretAccessKey = config.get<string>('storage.secretAccessKey');
    this.bucket =
      config.get<string>('storage.chatBucket') ??
      process.env.R2_CHAT_BUCKET?.trim();
    const existingBuckets = [
      config.get<string>('storage.publicBucket'),
      config.get<string>('storage.bucket'),
    ];
    if (
      endpoint &&
      accessKeyId &&
      secretAccessKey &&
      this.bucket &&
      !existingBuckets.includes(this.bucket)
    ) {
      this.client = new S3Client({
        endpoint,
        ...storageClientOptions(config.get<string>('storage.region')),
        credentials: { accessKeyId, secretAccessKey },
        requestChecksumCalculation: 'WHEN_REQUIRED',
      });
    }
  }

  private storage() {
    if (!this.client || !this.bucket)
      throw new ServiceUnavailableException(
        'Kho tệp chat riêng tư chưa được cấu hình.',
      );
    return { client: this.client, bucket: this.bucket };
  }

  async reserve(
    conversationId: string,
    userId: string,
    input: ReserveChatAttachmentDto,
  ) {
    await this.chat.assertParticipant(conversationId, userId);
    const { client, bucket } = this.storage();
    const id = randomUUID();
    const fileName = input.fileName.replace(/[\p{Cc}/\\]/gu, '_').trim();
    if (!fileName) throw new BadRequestException('Tên tệp không hợp lệ.');
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: 'chat-pending/' + id,
        ContentType: input.mimeType,
        ContentLength: input.sizeBytes,
      }),
      {
        expiresIn: UPLOAD_TTL,
        signableHeaders: new Set(['content-type', 'content-length']),
      },
    );
    await this.prisma.chatAttachment.create({
      data: {
        id,
        conversationId,
        uploaderId: userId,
        fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
      },
    });
    return { mediaId: id, uploadUrl };
  }

  async finalize(conversationId: string, userId: string, mediaId: string) {
    await this.chat.assertParticipant(conversationId, userId);
    const media = await this.prisma.chatAttachment.findFirst({
      where: { id: mediaId, conversationId, uploaderId: userId },
    });
    if (!media) throw new NotFoundException('Không tìm thấy tệp.');
    if (media.objectKey) return { mediaId };
    if (Date.now() - media.createdAt.getTime() > 30 * 60_000)
      throw new BadRequestException('Phiên tải tệp đã hết hạn.');
    const { client, bucket } = this.storage();
    const pendingKey = 'chat-pending/' + media.id;
    const finalKey = 'chat-media/' + randomUUID();
    let bytes: Buffer;
    try {
      const head = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: pendingKey }),
      );
      if (
        !head.ETag ||
        head.ContentLength !== media.sizeBytes ||
        head.ContentType !== media.mimeType
      )
        throw new Error('invalid upload metadata');
      const file = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: pendingKey,
          Range: `bytes=0-${media.sizeBytes - 1}`,
          IfMatch: head.ETag,
        }),
      );
      bytes = Buffer.from((await file.Body?.transformToByteArray()) ?? []);
      if (
        bytes.length !== media.sizeBytes ||
        !matchesMime(bytes, media.mimeType)
      )
        throw new Error('invalid upload content');
    } catch {
      throw new BadRequestException(
        'Tệp chưa được tải lên hoặc nội dung không khớp định dạng và dung lượng đã khai báo.',
      );
    }
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: finalKey,
        Body: bytes,
        ContentType: media.mimeType,
        ContentDisposition:
          media.mimeType === 'application/pdf' ? 'attachment' : 'inline',
        CacheControl: 'private, no-store',
      }),
    );
    try {
      const result = await this.prisma.chatAttachment.updateMany({
        where: { id: mediaId, objectKey: null },
        data: { objectKey: finalKey },
      });
      if (!result.count)
        await client
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: finalKey }))
          .catch(() => undefined);
    } catch (error) {
      await client
        .send(new DeleteObjectCommand({ Bucket: bucket, Key: finalKey }))
        .catch(() => undefined);
      throw error;
    }
    await client
      .send(new DeleteObjectCommand({ Bucket: bucket, Key: pendingKey }))
      .catch(() => undefined);
    return { mediaId };
  }

  async access(conversationId: string, userId: string, mediaId: string) {
    await this.chat.assertParticipant(conversationId, userId);
    const media = await this.prisma.chatAttachment.findFirst({
      where: {
        id: mediaId,
        conversationId,
        message: { is: { conversationId } },
      },
      select: { objectKey: true },
    });
    if (!media?.objectKey)
      throw new NotFoundException('Không tìm thấy tệp đã gửi.');
    const { client, bucket } = this.storage();
    const accessUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: media.objectKey }),
      { expiresIn: READ_TTL },
    );
    return { accessUrl };
  }
}
