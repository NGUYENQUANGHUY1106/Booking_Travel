import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OwnerCoverLocalService } from './owner-cover-local.service';
import { AvatarLocalService } from './avatar-local.service';
import { createStorageClient } from './s3-client';
import { ReviewImageLocalService } from './review-image-local.service';

const UPLOAD_URL_TTL_SECONDS = 300;

@Injectable()
export class StorageService {
  constructor(
    private readonly config: ConfigService,
    private readonly localCover: OwnerCoverLocalService,
    private readonly localAvatar: AvatarLocalService,
    private readonly localReview: ReviewImageLocalService,
  ) {}

  private hasPublicStorage() {
    return Boolean(
      this.config.get<string>('storage.endpoint') &&
      this.config.get<string>('storage.accessKeyId') &&
      this.config.get<string>('storage.secretAccessKey') &&
      this.config.get<string>('storage.publicBucket') &&
      this.config.get<string>('storage.publicBaseUrl'),
    );
  }

  private requireDevelopmentStorage() {
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Kho ?nh c?ng khai ch?a s?n s?ng.');
    }
  }

  isOwnerApplicationCoverUrl(userId: string, url: string) {
    const publicBaseUrl = this.config.get<string>('storage.publicBaseUrl');
    if (!publicBaseUrl) return false;
    const prefix = `${publicBaseUrl.replace(/\/$/, '')}/owner-applications/${encodeURIComponent(userId)}/`;
    return (
      url.startsWith(prefix) &&
      /^[0-9a-f-]{36}\.(?:jpg|png|webp)$/i.test(url.slice(prefix.length))
    );
  }

  async verifyOwnerApplicationCoverUrl(userId: string, url: string) {
    if (/\/api\/owner-covers\//.test(url)) {
      this.requireDevelopmentStorage();
      return this.localCover.verify(userId, url);
    }
    if (!this.isOwnerApplicationCoverUrl(userId, url))
      throw new BadRequestException(
        'Ảnh bìa không thuộc hồ sơ của bạn. Vui lòng tải ảnh lại.',
      );
    const endpoint = this.config.get<string>('storage.endpoint');
    const accessKeyId = this.config.get<string>('storage.accessKeyId');
    const secretAccessKey = this.config.get<string>('storage.secretAccessKey');
    const bucket = this.config.get<string>('storage.publicBucket');
    const publicBaseUrl = this.config.get<string>('storage.publicBaseUrl');
    if (
      !endpoint ||
      !accessKeyId ||
      !secretAccessKey ||
      !bucket ||
      !publicBaseUrl
    )
      throw new ServiceUnavailableException('Chưa cấu hình kho ảnh công khai.');
    const key = url.slice(`${publicBaseUrl.replace(/\/$/, '')}/`.length);
    const client = createStorageClient(
      endpoint,
      accessKeyId,
      secretAccessKey,
      this.config.get<string>('storage.region'),
    );
    try {
      const head = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (
        !head.ContentLength ||
        head.ContentLength < 8 ||
        head.ContentLength > 10 * 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(
          head.ContentType ?? '',
        )
      )
        throw new BadRequestException(
          'Ảnh bìa không hợp lệ. Vui lòng chọn ảnh khác.',
        );
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'Ảnh bìa chưa được tải lên. Vui lòng thử lại.',
      );
    }
  }

  async verifyUserAvatarUrl(userId: string, url: string) {
    if (/\/api\/user-avatars\//.test(url)) {
      this.requireDevelopmentStorage();
      return this.localAvatar.verify(userId, url);
    }

    const publicBaseUrl = this.config.get<string>('storage.publicBaseUrl');
    const prefix = publicBaseUrl
      ? `${publicBaseUrl.replace(/\/$/, '')}/avatars/${encodeURIComponent(userId)}/`
      : '';
    if (
      !prefix ||
      !url.startsWith(prefix) ||
      !/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/i.test(url.slice(prefix.length))
    )
      throw new BadRequestException(
        'Ảnh đại diện không thuộc tài khoản của bạn. Vui lòng tải ảnh lại.',
      );

    const endpoint = this.config.get<string>('storage.endpoint');
    const accessKeyId = this.config.get<string>('storage.accessKeyId');
    const secretAccessKey = this.config.get<string>('storage.secretAccessKey');
    const bucket = this.config.get<string>('storage.publicBucket');
    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket)
      throw new ServiceUnavailableException('Chưa cấu hình kho ảnh công khai.');

    const key = url.slice(`${publicBaseUrl!.replace(/\/$/, '')}/`.length);
    const client = createStorageClient(
      endpoint,
      accessKeyId,
      secretAccessKey,
      this.config.get<string>('storage.region'),
    );
    try {
      const head = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (
        !head.ContentLength ||
        head.ContentLength < 8 ||
        head.ContentLength > 5 * 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(
          head.ContentType ?? '',
        )
      )
        throw new BadRequestException(
          'Ảnh đại diện không hợp lệ. Vui lòng chọn ảnh khác.',
        );
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'Ảnh đại diện chưa được tải lên. Vui lòng thử lại.',
      );
    }
  }

  createOwnerCoverUploadUrl(
    key: string,
    contentType: string,
    sizeBytes: number,
  ) {
    const publicBucket = this.config.get<string>('storage.publicBucket');
    if (!this.hasPublicStorage() || !publicBucket) {
      this.requireDevelopmentStorage();
      return this.localCover.create(key, contentType, sizeBytes);
    }
    return this.createUploadUrl(key, contentType, publicBucket, sizeBytes);
  }

  createAvatarUploadUrl(key: string, contentType: string, sizeBytes: number) {
    const publicBucket = this.config.get<string>('storage.publicBucket');
    if (!this.hasPublicStorage() || !publicBucket) {
      this.requireDevelopmentStorage();
      return this.localAvatar.create(key, contentType, sizeBytes);
    }
    return this.createUploadUrl(key, contentType, publicBucket, sizeBytes);
  }

  createReviewImageUploadUrl(
    key: string,
    contentType: string,
    sizeBytes: number,
  ) {
    if (!this.hasPublicStorage()) {
      this.requireDevelopmentStorage();
      return this.localReview.create(key, contentType, sizeBytes);
    }

    return this.createUploadUrl(
      key,
      contentType,
      this.config.getOrThrow<string>('storage.publicBucket'),
      sizeBytes,
    );
  }

  async verifyReviewImage(key: string, contentType: string, maxBytes: number) {
    if (!this.hasPublicStorage()) {
      this.requireDevelopmentStorage();
      return this.localReview.verifyKey(key, contentType);
    }

    const client = createStorageClient(
      this.config.getOrThrow<string>('storage.endpoint'),
      this.config.getOrThrow<string>('storage.accessKeyId'),
      this.config.getOrThrow<string>('storage.secretAccessKey'),
      this.config.get<string>('storage.region'),
    );
    const head = await client
      .send(
        new HeadObjectCommand({
          Bucket: this.config.getOrThrow<string>('storage.publicBucket'),
          Key: key,
        }),
      )
      .catch(() => null);
    if (
      !head?.ContentLength ||
      head.ContentLength < 8 ||
      head.ContentLength > maxBytes ||
      head.ContentType !== contentType
    )
      throw new BadRequestException(
        'Ảnh đánh giá chưa được tải lên hoặc không hợp lệ.',
      );

    const baseUrl = this.config.getOrThrow<string>('storage.publicBaseUrl');
    return `${baseUrl.replace(/\/$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  async createUploadUrl(
    key: string,
    contentType: string,
    targetBucket?: string,
    sizeBytes?: number,
  ) {
    const endpoint = this.config.get<string>('storage.endpoint');
    const accessKeyId = this.config.get<string>('storage.accessKeyId');
    const secretAccessKey = this.config.get<string>('storage.secretAccessKey');
    const bucket = targetBucket ?? this.config.get<string>('storage.bucket');
    const publicBaseUrl = this.config.get<string>('storage.publicBaseUrl');
    if (
      !endpoint ||
      !accessKeyId ||
      !secretAccessKey ||
      !bucket ||
      !publicBaseUrl
    ) {
      throw new ServiceUnavailableException(
        'Dịch vụ tải ảnh chưa được cấu hình. Vui lòng kiểm tra biến môi trường R2.',
      );
    }

    const client = createStorageClient(
      endpoint,
      accessKeyId,
      secretAccessKey,
      this.config.get<string>('storage.region'),
    );
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      }),
      { expiresIn: UPLOAD_URL_TTL_SECONDS },
    );
    const encodedKey = key.split('/').map(encodeURIComponent).join('/');

    return {
      uploadUrl,
      publicUrl: `${publicBaseUrl.replace(/\/$/, '')}/${encodedKey}`,
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      contentType,
    };
  }
}
