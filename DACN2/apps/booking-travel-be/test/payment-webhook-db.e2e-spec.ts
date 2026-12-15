import { createHmac, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import {
  BookingPaymentMethod,
  BookingStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { AccessTokenGuard } from '../src/common/guards/access-token.guard';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { PlatformVouchersService } from '../src/modules/promotions/platform-vouchers.service';
import { OwnerPromotionsService } from '../src/modules/promotions/owner-promotions.service';
import { PricingService } from '../src/modules/pricing/pricing.service';
import { PaymentsController } from '../src/modules/payments/payments.controller';
import { PaymentExpiryService } from '../src/modules/payments/payment-expiry.service';
import { BookingInvoicesService } from '../src/modules/bookings/booking-invoices.service';
import {
  inventoryRange,
  loadInventoryDays,
} from '../src/modules/rooms/inventory';
import { PaymentsService } from '../src/modules/payments/payments.service';
import {
  SimulatorSignature,
  type SimulatorEvent,
} from '../src/modules/payments/simulator-signature';

const describeWithDatabase =
  process.env.RUN_DB_PAYMENT_E2E === '1' ? describe : describe.skip;

describeWithDatabase(
  'ST-BKG-05 signed webhook and PostgreSQL state machine',
  () => {
    const prisma = new PrismaService();
    const ownerId = randomUUID();
    const travelerId = randomUUID();
    const hotelId = randomUUID();
    const roomId = randomUUID();
    const merchantId = 'booking-travel-payment-e2e';
    const sentEventIds = new Set<string>();
    const original = {
      enabled: process.env.PAYMENT_SIMULATOR_ENABLED,
      merchant: process.env.PAYMENT_SIMULATOR_MERCHANT_ID,
      secret: process.env.PAYMENT_SIMULATOR_SECRET,
    };
    let signature: SimulatorSignature;
    let payments: PaymentsService;
    let app: INestApplication;

    const user = {
      id: travelerId,
      role: 'USER' as const,
      permissions: [],
      sessionId: 'payment-e2e-session',
    };
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const makeBooking = async (
      deadline = new Date(Date.now() + 10 * 60_000),
      method: BookingPaymentMethod = BookingPaymentMethod.SIMULATOR,
    ) =>
      prisma.booking.create({
        data: {
          code: `BT-${randomUUID().slice(0, 12)}`,
          userId: travelerId,
          hotelId,
          roomId,
          hotelNameSnapshot: 'Payment E2E hotel',
          hotelAddressSnapshot: 'Địa chỉ kiểm thử thanh toán',
          roomNameSnapshot: 'Payment E2E room',
          roomTypeSnapshot: 'QA',
          checkIn: new Date(`${day(30)}T00:00:00.000Z`),
          checkOut: new Date(`${day(32)}T00:00:00.000Z`),
          adults: 2,
          roomCount: 1,
          nights: 2,
          pricePerNight: new Prisma.Decimal('500000.00'),
          totalAmount: new Prisma.Decimal('1000000.00'),
          currency: 'VND',
          guestName: 'Payment E2E guest',
          guestEmail: 'guest@example.invalid',
          paymentMethod: method,
          status: BookingStatus.PENDING_PAYMENT,
          paymentDeadline: deadline,
        },
      });
    const eventFor = (
      reference: string,
      status: SimulatorEvent['status'],
      transactionId = randomUUID(),
    ): SimulatorEvent => ({
      eventId: randomUUID(),
      merchantId,
      merchantReference: reference,
      providerTxnId: transactionId,
      amount: '1000000.00',
      currency: 'VND',
      status,
    });
    const send = (event: SimulatorEvent, signatureOverride?: string) => {
      sentEventIds.add(event.eventId);
      const raw = JSON.stringify(event);
      const timestamp = String(Math.floor(Date.now() / 1000));
      return request(app.getHttpServer() as Server)
        .post('/api/payments/SIMULATOR/webhook')
        .set('Content-Type', 'application/json')
        .set('x-bt-simulator-timestamp', timestamp)
        .set(
          'x-bt-simulator-signature',
          signatureOverride ?? signature.sign(Buffer.from(raw), timestamp),
        )
        .send(raw);
    };

    const sepaySecret = 'local-e2e-' + randomUUID();
    const sepayEnv = {
      PAYMENT_SEPAY_ENABLED: 'true',
      PAYMENT_SEPAY_LIVE_ENABLED: 'false',
      SEPAY_ENVIRONMENT: 'test',
      SEPAY_BANK_CODE: 'MBBank',
      SEPAY_ACCOUNT_NUMBER: '1000000001',
      SEPAY_ACCOUNT_NAME: 'BOOKING TRAVEL TEST',
      SEPAY_PAYMENT_PREFIX: 'BTSBX',
      SEPAY_WEBHOOK_SECRET: sepaySecret,
      SEPAY_TEST_USER_IDS: travelerId,
      SEPAY_TEST_HOTEL_ID: hotelId,
    };
    const previousSePay = Object.fromEntries(
      Object.keys(sepayEnv).map((key) => [key, process.env[key]]),
    );
    const eventIds: string[] = [];
    let nextSePayId = Date.now();
    const sepayEvent = (code: string, amount = 1_000_000) => {
      const id = ++nextSePayId;
      eventIds.push(String(id));
      return {
        id,
        code,
        transferAmount: amount,
        content: `${code} booking`,
        transferType: 'in',
        gateway: sepayEnv.SEPAY_BANK_CODE,
        accountNumber: sepayEnv.SEPAY_ACCOUNT_NUMBER,
        transactionDate: new Date(Date.now() + 7 * 3_600_000)
          .toISOString()
          .slice(0, 19)
          .replace('T', ' '),
      };
    };
    const sendSePay = (
      event: ReturnType<typeof sepayEvent>,
      timestamp = String(Math.floor(Date.now() / 1000)),
      secret = sepaySecret,
    ) => {
      const raw = JSON.stringify(event);
      const digest = createHmac('sha256', secret)
        .update(`${timestamp}.${raw}`)
        .digest('hex');
      return request(app.getHttpServer() as Server)
        .post('/api/payments/sepay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-sepay-timestamp', timestamp)
        .set('x-sepay-signature', `sha256=${digest}`)
        .send(raw);
    };

    beforeAll(async () => {
      Object.assign(process.env, sepayEnv);
      process.env.PAYMENT_SIMULATOR_ENABLED = 'true';
      process.env.PAYMENT_SIMULATOR_MERCHANT_ID = merchantId;
      process.env.PAYMENT_SIMULATOR_SECRET =
        'payment-e2e-only-secret-longer-than-32-characters';
      signature = new SimulatorSignature();
      payments = new PaymentsService(prisma, signature);
      await prisma.$connect();
      for (const [id, role] of [
        [ownerId, 'HOTEL_OWNER'],
        [travelerId, 'USER'],
      ] as const)
        await prisma.user.create({
          data: {
            id,
            email: `${id}@example.invalid`,
            fullName: 'Payment E2E',
            passwordHash: 'unused',
            role,
            status: 'ACTIVE',
            isActive: true,
          },
        });
      await prisma.hotel.create({
        data: {
          id: hotelId,
          ownerId,
          name: 'Payment E2E hotel',
          slug: hotelId,
          status: 'APPROVED',
          isVisible: true,
        },
      });
      await prisma.room.create({
        data: {
          id: roomId,
          hotelId,
          name: 'Payment E2E room',
          type: 'QA',
          bedInfo: 'Double',
          quantity: 2,
          basePrice: 500000,
        },
      });
      const module = await Test.createTestingModule({
        controllers: [PaymentsController],
        providers: [
          PaymentsService,
          BookingInvoicesService,
          PlatformVouchersService,
          OwnerPromotionsService,
          PricingService,
          SimulatorSignature,
          { provide: PrismaService, useValue: prisma },
        ],
      })
        .overrideGuard(AccessTokenGuard)
        .useValue({ canActivate: () => true })
        .compile();
      app = module.createNestApplication({ rawBody: true });
      app.setGlobalPrefix('api');
      await app.init();
    });

    afterAll(async () => {
      if (app) await app.close();
      const bookings = await prisma.booking.findMany({
        where: { roomId },
        select: { id: true },
      });
      const ids = bookings.map((booking) => booking.id);
      const paymentIds = (
        await prisma.payment.findMany({
          where: { bookingId: { in: ids } },
          select: { id: true },
        })
      ).map((payment) => payment.id);
      await prisma.paymentOutboxEvent.deleteMany({
        where: { paymentId: { in: paymentIds } },
      });
      await prisma.paymentReconciliationCase.deleteMany({
        where: { paymentId: { in: paymentIds } },
      });
      await prisma.paymentWebhookReceipt.deleteMany({
        where: {
          OR: [
            { provider: 'SIMULATOR', eventId: { in: [...sentEventIds] } },
            {
              provider: { in: ['SEPAY_TEST', 'SEPAY'] },
              eventId: { in: eventIds },
            },
          ],
        },
      });
      await prisma.invoice.deleteMany({ where: { bookingId: { in: ids } } });
      await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: ids } } });
      await prisma.room.delete({ where: { id: roomId } });
      await prisma.hotel.delete({ where: { id: hotelId } });
      await prisma.user.deleteMany({
        where: { id: { in: [ownerId, travelerId] } },
      });
      await prisma.$disconnect();
      for (const [key, value] of [
        ['PAYMENT_SIMULATOR_ENABLED', original.enabled],
        ['PAYMENT_SIMULATOR_MERCHANT_ID', original.merchant],
        ['PAYMENT_SIMULATOR_SECRET', original.secret],
      ] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      for (const [key, value] of Object.entries(previousSePay)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });

    it('confirms one SePay booking, invoice and notification across simultaneous signed deliveries', async () => {
      const booking = await makeBooking(undefined, BookingPaymentMethod.SEPAY);
      const [payment, repeated] = await Promise.all([
        payments.init(booking.id, user),
        payments.init(booking.id, user),
      ]);
      expect(repeated.paymentId).toBe(payment.paymentId);
      const status = await payments.status(payment.paymentId, user);
      expect(status.transfer).toMatchObject({
        environment: 'test',
        qrUrl: null,
        content: payment.merchantReference,
      });
      const event = sepayEvent(payment.merchantReference);
      await sendSePay(event, '1000000000').expect(401);
      await sendSePay(event, undefined, 'invalid').expect(401);
      await sendSePay({ ...event, accountNumber: '1000000009' }).expect(401);
      await Promise.all([
        sendSePay(event).expect(200, { success: true }),
        sendSePay(event).expect(200, { success: true }),
      ]);
      expect(await payments.status(payment.paymentId, user)).toMatchObject({
        bookingStatus: 'CONFIRMED',
        paymentStatus: 'SUCCESS',
      });
      await expect(
        payments.status(payment.paymentId, { ...user, id: ownerId }),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        await prisma.paymentWebhookReceipt.count({
          where: { provider: 'SEPAY_TEST', eventId: String(event.id) },
        }),
      ).toBe(1);
      expect(
        await prisma.invoice.count({
          where: { bookingId: booking.id, documentType: 'PAYMENT_RECEIPT' },
        }),
      ).toBe(1);
      expect(
        await prisma.userNotification.count({
          where: {
            userId: travelerId,
            data: { path: ['bookingId'], equals: booking.id },
          },
        }),
      ).toBe(1);
    });

    it.each([
      [0, 'CONFIRMED', 'SUCCESS', 'CONFIRMED'],
      [-60_000, 'PENDING_PAYMENT', 'PENDING', 'TRANSACTION_BEFORE_PAYMENT'],
    ] as const)(
      'matches a Live MBBank timestamp offset %i only within the payment creation minute',
      async (offset, bookingStatus, paymentStatus, outcome) => {
        process.env.SEPAY_ENVIRONMENT = 'live';
        process.env.PAYMENT_SEPAY_LIVE_ENABLED = 'true';
        process.env.SEPAY_PAYMENT_PREFIX = 'BTPAY';
        try {
          const booking = await makeBooking(
            undefined,
            BookingPaymentMethod.SEPAY,
          );
          const payment = await payments.init(booking.id, user);
          const minute = Math.floor(Date.now() / 60_000) * 60_000 - 60_000;
          await prisma.payment.update({
            where: { id: payment.paymentId },
            data: { createdAt: new Date(minute + 5_484) },
          });
          const event = {
            ...sepayEvent(payment.merchantReference),
            transactionDate: new Date(minute + offset + 7 * 3_600_000)
              .toISOString()
              .slice(0, 19)
              .replace('T', ' '),
          };

          await sendSePay(event).expect(200, { success: true });
          expect(await payments.status(payment.paymentId, user)).toMatchObject({
            bookingStatus,
            paymentStatus,
          });
          const receipt = await prisma.paymentWebhookReceipt.findUnique({
            where: {
              provider_eventId: {
                provider: 'SEPAY',
                eventId: String(event.id),
              },
            },
          });
          expect(receipt?.outcome).toBe(outcome);
        } finally {
          Object.assign(process.env, sepayEnv);
        }
      },
    );

    it.each([
      [900_000, 'UNDERPAID'],
      [1_100_000, 'OVERPAID'],
    ] as const)(
      'reconciles SePay amount %s without confirming the booking',
      async (amount, reason) => {
        const booking = await makeBooking(
          undefined,
          BookingPaymentMethod.SEPAY,
        );
        const payment = await payments.init(booking.id, user);
        await sendSePay(sepayEvent(payment.merchantReference, amount)).expect(
          200,
          { success: true },
        );
        await sendSePay(sepayEvent(payment.merchantReference)).expect(200, {
          success: true,
        });
        expect(await payments.status(payment.paymentId, user)).toMatchObject({
          bookingStatus: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          reconciliationRequired: true,
          failureReason: reason,
        });
        expect(
          await prisma.paymentReconciliationCase.count({
            where: { paymentId: payment.paymentId, status: 'OPEN' },
          }),
        ).toBe(2);
      },
    );

    it('retains an unmatched transfer and sends a late matching SePay transfer to reconciliation', async () => {
      const unknown = sepayEvent('BTSBXFFFFDDDD0000');
      await sendSePay(unknown).expect(200, { success: true });
      expect(
        await prisma.paymentWebhookReceipt.findUnique({
          where: {
            provider_eventId: {
              provider: 'SEPAY_TEST',
              eventId: String(unknown.id),
            },
          },
        }),
      ).toMatchObject({ paymentId: null, outcome: 'UNKNOWN_REFERENCE' });
      const booking = await makeBooking(undefined, BookingPaymentMethod.SEPAY);
      const payment = await payments.init(booking.id, user);
      await prisma.booking.update({
        where: { id: booking.id },
        data: { paymentDeadline: new Date(Date.now() - 1000) },
      });
      await sendSePay(sepayEvent(payment.merchantReference)).expect(200, {
        success: true,
      });
      expect(await payments.status(payment.paymentId, user)).toMatchObject({
        bookingStatus: 'EXPIRED',
        reconciliationRequired: true,
      });
      expect(
        await prisma.invoice.count({ where: { bookingId: booking.id } }),
      ).toBe(0);
    });

    it('rejects invalid signatures and a signed amount mismatch without changing payment or booking', async () => {
      const booking = await makeBooking();
      const initiated = await payments.init(booking.id, user);
      const wrong = eventFor(initiated.merchantReference, 'SUCCESS');
      expect((await send(wrong, '0'.repeat(64))).status).toBe(401);
      expect(
        (await send({ ...wrong, merchantId: 'different-merchant' })).status,
      ).toBe(401);
      wrong.eventId = randomUUID();
      wrong.amount = '999999.00';
      expect((await send(wrong)).status).toBe(409);
      expect(
        (await send(eventFor('missing-payment-reference', 'SUCCESS'))).status,
      ).toBe(409);
      const currencyMismatch = eventFor(initiated.merchantReference, 'SUCCESS');
      currencyMismatch.currency = 'USD';
      expect((await send(currencyMismatch)).status).toBe(409);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: initiated.paymentId },
          })
        ).status,
      ).toBe(PaymentStatus.PENDING);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.PENDING_PAYMENT);
    });

    it('confirms once for eight concurrent copies and ignores later failure', async () => {
      const booking = await makeBooking();
      const initiated = await payments.init(booking.id, user);
      const event = eventFor(initiated.merchantReference, 'SUCCESS');
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => send(event)),
      );
      expect(responses.every((response) => response.status === 201)).toBe(true);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: initiated.paymentId },
          })
        ).status,
      ).toBe(PaymentStatus.SUCCESS);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.CONFIRMED);
      expect(
        await prisma.paymentOutboxEvent.count({
          where: { paymentId: initiated.paymentId },
        }),
      ).toBe(1);
      expect(
        await prisma.paymentWebhookReceipt.count({
          where: { paymentId: initiated.paymentId },
        }),
      ).toBe(1);
      expect((await send({ ...event, status: 'FAILED' })).status).toBe(409);
      expect(
        (await send({ ...event, eventId: randomUUID(), status: 'FAILED' }))
          .status,
      ).toBe(201);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: initiated.paymentId },
          })
        ).status,
      ).toBe(PaymentStatus.SUCCESS);
    }, 30_000);

    it('allows fail then success before the deadline, but does not reconfirm expired bookings', async () => {
      const booking = await makeBooking();
      const initiated = await payments.init(booking.id, user);
      const failed = eventFor(initiated.merchantReference, 'FAILED');
      expect((await send(failed)).status).toBe(201);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.PENDING_PAYMENT);
      expect(
        (await send({ ...failed, eventId: randomUUID(), status: 'SUCCESS' }))
          .status,
      ).toBe(201);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.CONFIRMED);

      const lateBooking = await makeBooking(new Date(Date.now() + 1_000));
      const latePayment = await payments.init(lateBooking.id, user);
      await prisma.booking.update({
        where: { id: lateBooking.id },
        data: { paymentDeadline: new Date(Date.now() - 1_000) },
      });
      await new PaymentExpiryService(prisma).expireDue();
      expect(
        (await send(eventFor(latePayment.merchantReference, 'SUCCESS'))).status,
      ).toBe(201);
      expect(
        (
          await prisma.booking.findUniqueOrThrow({
            where: { id: lateBooking.id },
          })
        ).status,
      ).toBe(BookingStatus.EXPIRED);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: latePayment.paymentId },
          })
        ).reconciliationRequired,
      ).toBe(true);
      expect(
        await prisma.paymentReconciliationCase.count({
          where: { paymentId: latePayment.paymentId },
        }),
      ).toBe(1);
    });

    it('does not expose another traveler payment status', async () => {
      const booking = await makeBooking();
      const initiated = await payments.init(booking.id, user);
      await expect(
        payments.status(initiated.paymentId, { ...user, id: 'someone-else' }),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('releases an unpaid hold once across concurrent workers', async () => {
      const booking = await makeBooking();
      const before = await loadInventoryDays(
        prisma,
        roomId,
        2,
        inventoryRange(day(30), day(32)),
      );
      await prisma.booking.update({
        where: { id: booking.id },
        data: { paymentDeadline: new Date(Date.now() - 1_000) },
      });
      await Promise.all([
        new PaymentExpiryService(prisma).expireDue(),
        new PaymentExpiryService(prisma).expireDue(),
      ]);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.EXPIRED);
      const after = await loadInventoryDays(
        prisma,
        roomId,
        2,
        inventoryRange(day(30), day(32)),
      );
      expect(after[0].booked).toBeLessThan(before[0].booked);
      await new PaymentExpiryService(prisma).expireDue();
      const repeated = await loadInventoryDays(
        prisma,
        roomId,
        2,
        inventoryRange(day(30), day(32)),
      );
      expect(repeated[0].booked).toBe(after[0].booked);
    });

    it('keeps inventory committed when a verified success predates the deadline', async () => {
      const deadline = new Date(Date.now() - 1_000);
      const booking = await makeBooking(deadline);
      await prisma.payment.create({
        data: {
          bookingId: booking.id,
          provider: 'SIMULATOR',
          merchantId,
          merchantReference: randomUUID(),
          amount: booking.totalAmount,
          currency: booking.currency,
          status: PaymentStatus.SUCCESS,
          succeededAt: new Date(deadline.getTime() - 1_000),
          reconciliationRequired: false,
        },
      });
      await new PaymentExpiryService(prisma).expireDue();
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.CONFIRMED);
    });

    it('keeps only one booking confirmation when a failed attempt is retried', async () => {
      const booking = await makeBooking();
      const first = await payments.init(booking.id, user);
      const failed = eventFor(first.merchantReference, 'FAILED');
      expect((await send(failed)).status).toBe(201);
      const second = await payments.init(booking.id, user);
      expect(second.paymentId).not.toBe(first.paymentId);
      expect(
        (await send({ ...failed, eventId: randomUUID(), status: 'SUCCESS' }))
          .status,
      ).toBe(201);
      expect(
        (await send(eventFor(second.merchantReference, 'SUCCESS'))).status,
      ).toBe(201);
      expect(
        (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }))
          .status,
      ).toBe(BookingStatus.CONFIRMED);
      expect(
        await prisma.paymentOutboxEvent.count({
          where: { payment: { bookingId: booking.id } },
        }),
      ).toBe(1);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: second.paymentId },
          })
        ).reconciliationRequired,
      ).toBe(true);
    });
  },
);
