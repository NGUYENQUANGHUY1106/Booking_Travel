import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { ChatMediaService } from '../src/modules/chat/chat-media.service';
import { ChatService } from '../src/modules/chat/chat.service';

const run =
  process.env.RUN_DB_CHAT_ATTACHMENTS_E2E === '1' ? describe : describe.skip;
const conversationId = 'seed-conversation-blue-horizon';
const path = '/api/conversations/' + conversationId;

run('ST-COM-03 attachment transport and access', () => {
  let app: INestApplication<App>;
  let storage: Server;
  const sockets: Socket[] = [];
  const sent = new Set<string>();
  const mediaIds: string[] = [];
  const createdConversations: string[] = [];
  const objects = new Map<string, { body: Buffer; type: string }>();
  const storagePort = () => (storage.address() as AddressInfo).port;
  const oldBucket = process.env.R2_CHAT_BUCKET;

  beforeAll(async () => {
    storage = createServer((req, res) => {
      const key = req.url?.split('?')[0] ?? '';
      const object = objects.get(key);
      if (req.method === 'PUT') {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          objects.set(key, {
            body: Buffer.concat(chunks),
            type: req.headers['content-type'] ?? '',
          });
          res.writeHead(200, { ETag: '"test-etag"' }).end();
        });
      } else if (req.method === 'DELETE') {
        objects.delete(key);
        res.writeHead(204).end();
      } else if (object) {
        res
          .writeHead(req.headers.range ? 206 : 200, {
            'Content-Length': object.body.length,
            'Content-Type': object.type,
            ETag: '"test-etag"',
          })
          .end(req.method === 'HEAD' ? undefined : object.body);
      } else {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) =>
      storage.listen(0, '127.0.0.1', resolve),
    );
    process.env.R2_CHAT_BUCKET = 'test-chat-bucket';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ChatMediaService)
      .useFactory({
        inject: [PrismaService, ChatService],
        factory: (prisma: PrismaService, chat: ChatService) =>
          new ChatMediaService(prisma, chat, newConfig()),
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
  });

  function newConfig() {
    return new ConfigService({
      storage: {
        endpoint: `http://127.0.0.1:${storagePort()}`,
        accessKeyId: 'storage-key-test',
        secretAccessKey: 'storage-secret-test',
      },
    });
  }

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    try {
      if (app) {
        const prisma = app.get(PrismaService);
        await prisma.message.deleteMany({ where: { id: { in: [...sent] } } });
        await prisma.chatAttachment.deleteMany({
          where: { id: { in: mediaIds } },
        });
        await prisma.conversation.deleteMany({
          where: { id: { in: createdConversations } },
        });
      }
    } finally {
      if (oldBucket === undefined) delete process.env.R2_CHAT_BUCKET;
      else process.env.R2_CHAT_BUCKET = oldBucket;
      await app?.close();
      if (storage)
        await new Promise<void>((resolve) => storage.close(() => resolve()));
    }
  });

  it('sends verified images, PDFs, locations and booking cards to the other participant', async () => {
    const http = request(app.getHttpServer());
    async function token(identifier: string, password: string) {
      const login = await http
        .post('/api/auth/login')
        .send({ identifier, password })
        .expect(200);
      return (login.body as { accessToken: string }).accessToken;
    }
    async function connect(accessToken: string) {
      const socket = io((await app.getUrl()) + '/chat', {
        auth: { token: accessToken },
        transports: ['websocket'],
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      expect(
        await socket
          .timeout(3_000)
          .emitWithAck('conversation:join', { conversationId }),
      ).toEqual({ ok: true });
      return socket;
    }
    const guest = await token('traveler@bookingtravel.vn', 'traveler123');
    const owner = await token('owner@bookingtravel.vn', 'owner123');
    const otherOwner = await token('owner-b@bookingtravel.vn', 'owner123');
    const outsider = await token('traveler-b@bookingtravel.vn', 'traveler123');
    await http
      .post('/api/conversations')
      .auth(owner, { type: 'bearer' })
      .send({ hotelId: 'seed-hotel-blue-horizon' })
      .expect(400);
    const opened = await http
      .post('/api/conversations')
      .auth(otherOwner, { type: 'bearer' })
      .send({ hotelId: 'seed-hotel-blue-horizon' })
      .expect(201);
    const openedConversation = opened.body as {
      id: string;
      hotelId: string;
      userId: string;
      ownerId: string;
    };
    createdConversations.push(openedConversation.id);
    expect(openedConversation.hotelId).toBe('seed-hotel-blue-horizon');
    expect(openedConversation.userId).not.toBe(openedConversation.ownerId);
    await http
      .get('/api/conversations/' + openedConversation.id)
      .auth(owner, { type: 'bearer' })
      .expect(200);
    const sender = await connect(guest);
    const recipient = await connect(owner);
    await http
      .get(path + '/booking-cards')
      .auth(outsider, { type: 'bearer' })
      .expect(403);
    async function send(
      input: Record<string, unknown>,
      expected: Record<string, unknown>,
    ) {
      const received = new Promise<unknown>((resolve) =>
        recipient.once('message:new', resolve),
      );
      const ack = (await sender
        .timeout(3_000)
        .emitWithAck('message:attachment', { conversationId, ...input })) as {
        ok: boolean;
        message: { id: string };
      };
      if (ack.message) sent.add(ack.message.id);
      expect(ack.ok).toBe(true);
      expect(ack.message).toMatchObject(expected);
      await expect(received).resolves.toMatchObject({
        id: ack.message.id,
        ...expected,
      });
    }

    await http
      .get(path + '/booking-cards')
      .auth(guest, { type: 'bearer' })
      .expect(200)
      .expect(({ body }: { body: unknown }) => {
        expect(body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: 'seed-booking-confirmed' }),
          ]),
        );
      });
    expect(
      await sender.timeout(3_000).emitWithAck('message:attachment', {
        conversationId,
        kind: 'BOOKING_CARD',
        id: 'seed-booking-owner-b-traveler-b',
      }),
    ).toMatchObject({ ok: false });
    await send(
      { kind: 'BOOKING_CARD', id: 'seed-booking-confirmed' },
      { type: 'BOOKING_CARD', payload: { id: 'seed-booking-confirmed' } },
    );
    const textInput = {
      conversationId,
      content: 'Tôi gửi vị trí ngay sau đây.',
      requestId: `integration-${Date.now()}`,
    };
    const textAck = (await sender
      .timeout(3_000)
      .emitWithAck('message:send', textInput)) as {
      ok: boolean;
      message: { id: string };
    };
    expect(textAck.ok).toBe(true);
    sent.add(textAck.message.id);
    await send(
      { kind: 'LOCATION', latitude: 16.067, longitude: 108.21 },
      { type: 'LOCATION', payload: { latitude: 16.067, longitude: 108.21 } },
    );
    expect(
      await sender.timeout(3_000).emitWithAck('message:send', textInput),
    ).toMatchObject({
      ok: true,
      message: { id: textAck.message.id },
    });
    await http
      .post(path + '/attachments')
      .auth(guest, { type: 'bearer' })
      .send({
        fileName: 'a.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 10485761,
      })
      .expect(400);
    for (const [type, fileName, mimeType, bytes] of [
      [
        'IMAGE',
        'photo.png',
        'image/png',
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]),
      ],
      [
        'FILE',
        'guide.pdf',
        'application/pdf',
        Buffer.from('%PDF-1.7\nExample'),
      ],
    ] as const) {
      const reservation = await http
        .post(path + '/attachments')
        .auth(guest, { type: 'bearer' })
        .send({ fileName, mimeType, sizeBytes: bytes.length })
        .expect(201);
      const { mediaId, uploadUrl } = reservation.body as {
        mediaId: string;
        uploadUrl: string;
      };
      mediaIds.push(mediaId);
      const mediaPath = path + '/attachments/' + mediaId;
      expect(
        new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders'),
      ).toContain('content-length;content-type');
      const upload = (body: Buffer) =>
        fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: Uint8Array.from(body),
        });
      expect((await upload(Buffer.alloc(bytes.length))).ok).toBe(true);
      await http
        .post(mediaPath + '/finalize')
        .auth(guest, { type: 'bearer' })
        .expect(400);
      expect((await upload(bytes)).ok).toBe(true);
      await http
        .post(mediaPath + '/finalize')
        .auth(owner, { type: 'bearer' })
        .expect(404);
      await http
        .post(mediaPath + '/finalize')
        .auth(guest, { type: 'bearer' })
        .expect(201);
      await http
        .get(mediaPath + '/access')
        .auth(owner, { type: 'bearer' })
        .expect(404);
      await send(
        { kind: 'MEDIA', id: mediaId },
        { type, attachment: { id: mediaId, fileName } },
      );
      await http.get(mediaPath + '/access').expect(401);
      await http
        .get(mediaPath + '/access')
        .auth(outsider, { type: 'bearer' })
        .expect(403);
      const access = await http
        .get(mediaPath + '/access')
        .auth(owner, { type: 'bearer' })
        .expect(200);
      const { accessUrl } = access.body as { accessUrl: string };
      expect(Buffer.from(await (await fetch(accessUrl)).arrayBuffer())).toEqual(
        bytes,
      );
    }
    const messages = await http
      .get(path + '/messages')
      .auth(owner, { type: 'bearer' })
      .expect(200);
    const history = messages.body as { id: string; type: string }[];
    expect(history.filter(({ id }) => id === textAck.message.id)).toHaveLength(
      1,
    );
    expect(history.map(({ type }) => type)).toEqual(
      expect.arrayContaining([
        'TEXT',
        'IMAGE',
        'FILE',
        'LOCATION',
        'BOOKING_CARD',
      ]),
    );
  }, 30_000);
});
