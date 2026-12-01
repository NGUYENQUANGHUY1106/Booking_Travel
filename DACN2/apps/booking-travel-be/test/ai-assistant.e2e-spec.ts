import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AssistantProvider } from '../src/modules/ai/assistant-provider';

const run = process.env.RUN_DB_AI01_E2E === '1' ? describe : describe.skip;

run('ST-AI-01 HTTP and PostgreSQL travel assistant', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let conversationId: string | undefined;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AssistantProvider)
      .useValue({ configured: () => false })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      if (conversationId) {
        await prisma.aiConversation.delete({ where: { id: conversationId } });
      }
    } finally {
      await app?.close();
    }
  });

  it('answers from the published hotel and retains context on follow-up', async () => {
    const hotel = await prisma.hotel.findUniqueOrThrow({
      where: { id: 'seed-hotel-blue-horizon' },
    });
    const http = request(app.getHttpServer());
    const endpoint = '/api/ai/assistant/messages';
    const first = await http
      .post(endpoint)
      .send({
        message: 'Khách sạn này có những tiện nghi gì?',
        context: { hotelId: hotel.id },
      })
      .expect(201);
    const session = first.body as {
      conversationId: string;
      guestSessionId: string;
    };
    conversationId = session.conversationId;
    const answer = {
      status: 'ANSWER',
      sources: [{ type: 'HOTEL', id: hotel.id, label: hotel.name }],
      provider: { mode: 'DETERMINISTIC', status: 'NOT_CONFIGURED' },
    };
    expect(first.body).toMatchObject(answer);
    expect(first.body).toHaveProperty(
      'answer',
      expect.stringContaining(hotel.name),
    );
    expect(await prisma.aiMessage.count({ where: { conversationId } })).toBe(2);

    const followUp = await http
      .post(endpoint)
      .send({
        conversationId,
        guestSessionId: session.guestSessionId,
        message: 'Giờ nhận phòng là mấy giờ?',
      })
      .expect(201);
    expect(followUp.body).toMatchObject({ ...answer, conversationId });
    expect(await prisma.aiMessage.count({ where: { conversationId } })).toBe(4);
  }, 30_000);
});
