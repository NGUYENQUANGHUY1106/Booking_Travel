import { BadRequestException } from '@nestjs/common';
import { AdminAnalyticsService } from './admin-analytics.service';

describe('Admin system analytics', () => {
  const rows = [
    [{ day: '2026-11-30', count: 2n }],
    [
      { day: '2026-11-30', status: 'CHECKED_IN', count: 1n, value: '2900000' },
      { day: '2026-11-30', status: 'CANCELLED', count: 1n, value: '0' },
      { day: '2026-11-30', status: 'EXPIRED', count: 1n, value: '0' },
    ],
    [{ day: '2026-11-30', amount: '2900000' }],
    [{ day: '2026-11-30', amount: '1000000' }],
    [{ day: '2026-11-30', amount: '500000' }],
  ];
  const raw = jest.fn();
  const prisma = {
    $queryRaw: raw,
    hotel: {
      groupBy: jest
        .fn()
        .mockResolvedValue([
          { status: 'APPROVED', isVisible: true, _count: { id: 2 } },
        ]),
    },
  };
  const service = new AdminAnalyticsService(prisma as never);

  beforeEach(() => {
    raw.mockReset();
    rows.forEach((row) => raw.mockResolvedValueOnce(row));
  });

  it('keeps booking value, hotel collections, verified online payments and completed refunds separate', async () => {
    const report = await service.report({
      dateFrom: '2026-11-30',
      dateTo: '2026-12-01',
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(report.from.toISOString()).toBe('2026-11-29T17:00:00.000Z');
    expect(report.totals).toMatchObject({
      bookings: 3,
      cancelled: 1,
      expired: 1,
      cancellationRatePercent: 33.33,
      bookingValue: '2900000',
      collectedAtProperty: '2900000',
      collectedOnline: '1000000',
      grossCollected: '3900000',
      refunded: '500000',
      netCollected: '3400000',
      activeHotels: 2,
      searchEvents: null,
      platformRevenue: null,
    });
    expect(report.series).toHaveLength(1);
    expect(report.series[0].netCollected).toBe(report.totals.netCollected);
  });

  it('rejects invalid or oversized ranges before querying the database', async () => {
    await expect(
      service.report({ dateFrom: '2026-12-01', dateTo: '2026-11-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.report({ dateFrom: '2024-01-01', dateTo: '2026-01-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.report({ dateFrom: '2026-11-31', dateTo: '2026-12-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(raw).not.toHaveBeenCalled();
  });
});
