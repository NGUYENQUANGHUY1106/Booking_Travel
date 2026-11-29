import { UserRole } from '@prisma/client';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  type BookingQuoteClaims,
  BookingQuoteToken,
} from '../bookings/booking-quote-token';
import type { AssistantProvider } from './assistant-provider';
import { PriceInsightService } from './price-insight.service';

describe('PriceInsightService', () => {
  const user = {
    id: 'guest',
    sessionId: 'session',
    role: UserRole.USER,
    permissions: [],
  };
  const dates = ['02', '03', '04', '05', '06', '09', '10', '11', '12', '13'];
  const history = dates.map((day, i) => ({
    id: 'stay-' + i,
    checkIn: new Date('2026-11-' + day),
    checkOut: new Date(Date.UTC(2026, 10, Number(day) + 1)),
    nightlyRatesSnapshot: [{ date: '2026-11-' + day, price: '1200000' }],
  }));

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-29T09:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  function setup(claims: Partial<BookingQuoteClaims> = {}) {
    const findMany = jest.fn().mockResolvedValue(history);
    const prisma = {
      booking: { findMany },
      room: { findFirst: jest.fn().mockResolvedValue({ id: 'room' }) },
    } as unknown as PrismaService;
    const quote: BookingQuoteClaims = {
      version: 1,
      id: 'quote',
      userId: user.id,
      sessionId: user.sessionId,
      roomId: 'room',
      hotelId: 'hotel',
      checkIn: '2026-11-30',
      checkOut: '2026-12-02',
      roomCount: 2,
      adults: 2,
      children: 0,
      currency: 'VND',
      totalAmount: '4800000',
      cancellationPolicyHash: 'test',
      issuedAt: Date.now(),
      expiresAt: Date.now() + 60_000,
      ...claims,
    };
    const quoteTokens = new BookingQuoteToken();
    jest.spyOn(quoteTokens, 'verify').mockReturnValue(quote);
    const complete = jest
      .fn()
      .mockResolvedValue({ answer: 'Giá ngày mai chắc chắn sẽ giảm.' });
    const provider = { configured: jest.fn().mockReturnValue(false), complete };
    const service = new PriceInsightService(
      prisma,
      quoteTokens,
      provider as unknown as AssistantProvider,
    );
    return { service, findMany, provider };
  }

  it.each([
    ['4000000', '1000000.00', 'LOWER'],
    ['4800000', '1200000.00', 'TYPICAL'],
    ['5600000', '1400000.00', 'HIGHER'],
  ])(
    'compares %s using the quoted per-room nightly price',
    async (totalAmount, currentNightly, label) => {
      const { service, findMany } = setup({ totalAmount });
      await expect(service.get('quote', user)).resolves.toMatchObject({
        status: 'READY',
        label,
        currentNightly,
        baselineNightly: '1200000.00',
        comparison: 'SEASONAL',
        confidence: 'MEDIUM',
        sampleNights: 10,
      });
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            roomId: 'room',
            currency: 'VND',
            status: 'COMPLETED',
          }) as unknown,
        }),
      );
    },
  );

  it('excludes voucher discounts and rejects unapproved model wording', async () => {
    const { service, provider } = setup({
      totalAmount: '4000000',
      voucher: {
        id: 'voucher',
        code: 'TEST',
        version: 1,
        baseAmount: '4800000',
        discount: '800000',
      },
    });
    provider.configured.mockReturnValue(true);
    await expect(service.get('quote', user)).resolves.toMatchObject({
      label: 'TYPICAL',
      explanation:
        'Giá mỗi đêm nằm trong khoảng thường thấy của hạng phòng này.',
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it('withholds a label if any quoted day type lacks observations', async () => {
    const { service, provider } = setup({
      checkIn: '2026-12-04',
      checkOut: '2026-12-06',
    });
    const insight = await service.get('quote', user);
    expect(insight).toMatchObject({
      status: 'INSUFFICIENT_HISTORY',
      confidence: 'LOW',
    });
    expect(insight).not.toHaveProperty('label');
    expect(provider.complete).not.toHaveBeenCalled();
  });

  it('prevents using the same quote from a different session', async () => {
    const { service, findMany } = setup();
    await expect(
      service.get('quote', { ...user, sessionId: 'different' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(findMany).not.toHaveBeenCalled();
  });
});
