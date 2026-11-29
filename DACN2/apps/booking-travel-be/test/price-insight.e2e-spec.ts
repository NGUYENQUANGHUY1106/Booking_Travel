import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AssistantProvider } from '../src/modules/ai/assistant-provider';
import { inventoryDate, todayInVietnam } from '../src/modules/rooms/inventory';

const db =
  process.env.RUN_DB_PRICE_INSIGHT_E2E === '1' ? describe : describe.skip;

db('ST-AI-09 with HTTP, quotes and PostgreSQL', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const prefix = 'SCRUM104-' + randomUUID();
  const email = 'traveler@bookingtravel.vn';
  const dayMs = 86_400_000;
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const weekday = (date: Date) => ![0, 6].includes(date.getUTCDay());

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AssistantProvider)
      .useValue({ configured: () => false })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      await prisma?.booking.deleteMany({
        where: { code: { startsWith: prefix } },
      });
    } finally {
      await app?.close();
    }
  });

  it('reports missing history, then compares the unchanged quote to completed room stays', async () => {
    const http = request(app.getHttpServer());
    const login = await http
      .post('/api/auth/login')
      .send({ identifier: email, password: 'traveler123' })
      .expect(200);
    const auth =
      'Bearer ' + (login.body as { accessToken: string }).accessToken;
    const room = await prisma.room.findUniqueOrThrow({
      where: { id: 'seed-room-deluxe-sea-view' },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const now = inventoryDate(todayInVietnam()).getTime();
    const dates = Array.from(
      { length: 21 },
      (_, i) => new Date(now - (i + 2) * dayMs),
    ).filter(weekday);
    const start = Array.from(
      { length: 7 },
      (_, i) => new Date(now + (i + 16) * dayMs),
    ).find(weekday)!;
    const quote = await http
      .post('/api/bookings/quote')
      .set('Authorization', auth)
      .send({
        hotelId: room.hotelId,
        roomId: room.id,
        checkIn: iso(start),
        checkOut: iso(new Date(start.getTime() + dayMs)),
        adults: 1,
        roomCount: 1,
      })
      .expect(201);
    const original = quote.body as { quoteId: string; roomSubtotal: string };
    const payload = { quoteId: original.quoteId };
    await http.post('/api/ai/price-insight').send(payload).expect(401);
    const insufficient = await http
      .post('/api/ai/price-insight')
      .set('Authorization', auth)
      .send(payload)
      .expect(200);
    expect(insufficient.body).toMatchObject({
      status: 'INSUFFICIENT_HISTORY',
      confidence: 'LOW',
    });

    const baseline = Number(original.roomSubtotal) + 500_000;
    await prisma.booking.createMany({
      data: dates.map((date, index) => ({
        code: prefix + '-' + index,
        hotelId: room.hotelId,
        roomId: room.id,
        userId: user.id,
        hotelNameSnapshot: 'Test hotel',
        hotelAddressSnapshot: 'Test',
        roomNameSnapshot: room.name,
        roomTypeSnapshot: room.type,
        checkIn: date,
        checkOut: new Date(date.getTime() + dayMs),
        adults: 1,
        nights: 1,
        pricePerNight: baseline,
        totalAmount: baseline,
        currency: room.currency,
        status: 'COMPLETED',
        guestName: 'Demo fixture',
        guestEmail: 'demo@example.invalid',
        nightlyRatesSnapshot: [{ date: iso(date), price: String(baseline) }],
      })),
    });

    const insight = await http
      .post('/api/ai/price-insight')
      .set('Authorization', auth)
      .send(payload)
      .expect(200);
    expect(insight.headers['cache-control']).toBe('private, no-store');
    expect(insight.body).toMatchObject({
      status: 'READY',
      label: 'LOWER',
      confidence: 'MEDIUM',
      currentNightly: Number(original.roomSubtotal).toFixed(2),
      baselineNightly: baseline.toFixed(2),
    });
  }, 30_000);
});
