import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AdminAnalyticsService } from '../src/modules/analytics/admin-analytics.service';

const describeWithDatabase =
  process.env.RUN_DB_ADMIN_ANALYTICS_E2E === '1' ? describe : describe.skip;

describeWithDatabase('ST-ADM-10 PostgreSQL analytics reconciliation', () => {
  const prisma = new PrismaClient();
  const analytics = new AdminAnalyticsService(prisma as never);
  const ownerIds = [randomUUID(), randomUUID()];
  const guestId = randomUUID();
  const hotelIds = [randomUUID(), randomUUID()];
  const roomIds = [randomUUID(), randomUUID()];
  const bookingIds = Array.from({ length: 5 }, () => randomUUID());
  const paymentIds = [randomUUID(), randomUUID(), randomUUID()];
  const refundIds = [randomUUID(), randomUUID()];
  const reportQuery = {
    dateFrom: '2026-11-01',
    dateTo: '2026-12-01',
    timezone: 'Asia/Ho_Chi_Minh',
  };

  beforeAll(async () => prisma.$connect());
  afterAll(async () => prisma.$disconnect());

  it('counts hotel collections once, ignores pending payment, and subtracts only completed refunds', async () => {
    const baseline = await analytics.report(reportQuery);
    const code = randomUUID().slice(0, 12);
    try {
      for (const [index, id] of ownerIds.entries()) {
        await prisma.user.create({
          data: {
            id,
            email: `${id}@example.invalid`,
            fullName: `Analytics owner ${index}`,
            passwordHash: 'unused',
            role: 'HOTEL_OWNER',
            status: 'ACTIVE',
            isActive: true,
            createdAt: new Date('2026-11-10T08:00:00Z'),
          },
        });
        await prisma.hotel.create({
          data: {
            id: hotelIds[index],
            ownerId: id,
            slug: `analytics-${code}-${index}`,
            name: `Analytics hotel ${index}`,
            status: 'APPROVED',
            isVisible: true,
          },
        });
        await prisma.room.create({
          data: {
            id: roomIds[index],
            hotelId: hotelIds[index],
            name: 'Standard',
            type: 'STANDARD',
            bedInfo: '1 queen',
            basePrice: '1000000',
          },
        });
      }
      await prisma.user.create({
        data: {
          id: guestId,
          email: `${guestId}@example.invalid`,
          fullName: 'Analytics guest',
          passwordHash: 'unused',
          role: 'USER',
          status: 'ACTIVE',
          isActive: true,
          createdAt: new Date('2026-11-10T08:00:00Z'),
        },
      });
      const bookings = [
        {
          createdAt: '2026-10-31T16:59:59Z',
          status: 'CHECKED_IN',
          total: '2900000',
          hotel: 0,
        },
        {
          createdAt: '2026-11-10T08:00:00Z',
          status: 'CHECKED_IN',
          total: '900000',
          hotel: 1,
        },
        {
          createdAt: '2026-11-11T08:00:00Z',
          status: 'CANCELLED',
          total: '800000',
          hotel: 1,
        },
        {
          createdAt: '2026-11-12T08:00:00Z',
          status: 'EXPIRED',
          total: '700000',
          hotel: 1,
        },
        {
          createdAt: '2026-11-13T08:00:00Z',
          status: 'COMPLETED',
          total: '1000000',
          hotel: 0,
        },
      ] as const;
      for (const [index, booking] of bookings.entries()) {
        await prisma.booking.create({
          data: {
            id: bookingIds[index],
            code: `ADM10-${code}-${index}`,
            userId: guestId,
            hotelId: hotelIds[booking.hotel],
            roomId: roomIds[booking.hotel],
            hotelNameSnapshot: `Analytics hotel ${booking.hotel}`,
            hotelAddressSnapshot: 'Test address',
            roomNameSnapshot: 'Standard',
            roomTypeSnapshot: 'STANDARD',
            checkIn: new Date('2026-12-10T00:00:00Z'),
            checkOut: new Date('2026-12-11T00:00:00Z'),
            adults: 1,
            nights: 1,
            pricePerNight: booking.total,
            totalAmount: booking.total,
            guestName: 'Analytics guest',
            guestEmail: `${guestId}@example.invalid`,
            status: booking.status,
            createdAt: new Date(booking.createdAt),
          },
        });
      }
      await prisma.payment.createMany({
        data: [
          {
            id: paymentIds[0],
            bookingId: bookingIds[0],
            method: 'PAY_AT_HOTEL',
            status: 'PAID',
            amount: '2900000',
            paidAt: new Date('2026-11-01T00:00:00Z'),
            collectedById: ownerIds[0],
          },
          {
            id: paymentIds[1],
            bookingId: bookingIds[1],
            method: 'PAY_AT_HOTEL',
            status: 'PENDING',
            amount: '900000',
          },
          {
            id: paymentIds[2],
            bookingId: bookingIds[4],
            method: null,
            status: 'PARTIALLY_REFUNDED',
            amount: '1000000',
            providerTxnId: `ADM10-${code}`,
            succeededAt: new Date('2026-11-15T08:00:00Z'),
          },
        ],
      });
      await prisma.refundRequest.createMany({
        data: [
          {
            id: refundIds[0],
            bookingId: bookingIds[4],
            paymentId: paymentIds[2],
            requesterId: guestId,
            eventKey: `PENDING-${code}`,
            idempotencyKey: `PENDING-${code}`,
            provider: 'SIMULATOR',
            amount: '500000',
            currency: 'VND',
            reason: 'Test pending refund',
            calculationBasis: {},
            status: 'PENDING_REVIEW',
          },
          {
            id: refundIds[1],
            bookingId: bookingIds[4],
            paymentId: paymentIds[2],
            requesterId: guestId,
            eventKey: `COMPLETED-${code}`,
            idempotencyKey: `COMPLETED-${code}`,
            provider: 'SIMULATOR',
            amount: '200000',
            currency: 'VND',
            reason: 'Test completed refund',
            calculationBasis: {},
            status: 'COMPLETED',
            completedAt: new Date('2026-11-20T08:00:00Z'),
          },
        ],
      });

      const report = await analytics.report(reportQuery);
      const delta = (
        key: 'newUsers' | 'activeHotels' | 'bookings' | 'cancelled' | 'expired',
      ) => report.totals[key] - baseline.totals[key];
      const moneyDelta = (
        key:
          | 'bookingValue'
          | 'collectedAtProperty'
          | 'collectedOnline'
          | 'grossCollected'
          | 'refunded'
          | 'netCollected',
      ) => Number(report.totals[key]) - Number(baseline.totals[key]);
      expect(delta('newUsers')).toBe(3);
      expect(delta('activeHotels')).toBe(2);
      expect(delta('bookings')).toBe(4);
      expect(delta('cancelled')).toBe(1);
      expect(delta('expired')).toBe(1);
      expect(moneyDelta('bookingValue')).toBe(1900000);
      expect(moneyDelta('collectedAtProperty')).toBe(2900000);
      expect(moneyDelta('collectedOnline')).toBe(1000000);
      expect(moneyDelta('grossCollected')).toBe(3900000);
      expect(moneyDelta('refunded')).toBe(200000);
      expect(moneyDelta('netCollected')).toBe(3700000);
      expect(report.totals.searchEvents).toBeNull();
    } finally {
      await prisma.refundRequest.deleteMany({
        where: { id: { in: refundIds } },
      });
      await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
      await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
      await prisma.hotel.deleteMany({ where: { id: { in: hotelIds } } });
      await prisma.user.deleteMany({
        where: { id: { in: [...ownerIds, guestId] } },
      });
    }
  });
});
