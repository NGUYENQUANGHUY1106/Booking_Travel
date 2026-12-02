import {
  BookingStatus,
  FraudFlagStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { FraudScanService } from './fraud-scan.service';

const AS_OF = new Date('2026-12-02T12:00:00.000Z');

function source(
  overrides: {
    bookings?: unknown[];
    payments?: unknown[];
    reviews?: unknown[];
    reconciliations?: unknown[];
  } = {},
) {
  const prisma = {
    fraudDetectorConfig: { findMany: jest.fn().mockResolvedValue([]) },
    booking: {
      findMany: jest.fn().mockResolvedValue(overrides.bookings ?? []),
    },
    payment: {
      findMany: jest.fn().mockResolvedValue(overrides.payments ?? []),
    },
    review: { findMany: jest.fn().mockResolvedValue(overrides.reviews ?? []) },
    paymentReconciliationCase: {
      findMany: jest.fn().mockResolvedValue(overrides.reconciliations ?? []),
    },
    fraudFlag: {
      create: jest.fn().mockResolvedValue({ id: 'flag-1' }),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    fraudFlagEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
  );
  return prisma;
}

describe('FraudScanService', () => {
  it('ignores an ordinary cancellation and a pay-at-hotel payment awaiting collection', async () => {
    const prisma = source({
      bookings: [
        {
          id: 'booking-1',
          userId: 'user-1',
          hotelId: 'hotel-1',
          status: BookingStatus.CANCELLED,
          updatedAt: AS_OF,
          cancelledAt: AS_OF,
        },
      ],
    });
    const result = await new FraudScanService(prisma as never).scan(AS_OF);
    expect(result).toBe(0);
    expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
    const paymentQuery = prisma.payment.findMany.mock.calls as unknown as Array<
      [{ where: { status: { in: PaymentStatus[] } } }]
    >;
    expect(paymentQuery[0][0].where.status.in).toEqual([
      PaymentStatus.PAID,
      PaymentStatus.SUCCESS,
    ]);
  });

  it('flags four independent booking exits with evidence and a stable dedup key', async () => {
    const bookings = [0, 1, 2, 3].map((index) => ({
      id: `booking-${index}`,
      userId: 'user-1',
      hotelId: 'hotel-1',
      status: BookingStatus.EXPIRED,
      updatedAt: new Date(AS_OF.getTime() - (4 - index) * 60_000),
      cancelledAt: null,
    }));
    const prisma = source({ bookings });
    const scanner = new FraudScanService(prisma as never);
    expect(await scanner.scan(AS_OF)).toBe(1);
    expect(await scanner.scan(AS_OF)).toBe(1);
    const calls = prisma.fraudFlag.create.mock.calls as unknown as Array<
      [
        {
          data: {
            dedupKey: string;
            reasonCodes: string[];
            evidenceRefs: unknown[];
            score: number;
          };
        },
      ]
    >;
    expect(calls[0][0].data.dedupKey).toBe(calls[1][0].data.dedupKey);
    expect(calls[0][0].data.reasonCodes).toEqual(['BOOKING_EXIT_BURST']);
    expect(calls[0][0].data.evidenceRefs).toHaveLength(4);
    expect(calls[0][0].data.score).toBe(55);
    expect(prisma.payment.findMany).toHaveBeenCalled();
  });

  it('flags only a settled payment whose amount differs from the booked amount', async () => {
    const payment = {
      id: 'payment-1',
      bookingId: 'booking-1',
      amount: new Prisma.Decimal(90),
      currency: 'VND',
      paidAt: AS_OF,
      succeededAt: null,
      createdAt: AS_OF,
      updatedAt: AS_OF,
      booking: {
        totalAmount: new Prisma.Decimal(100),
        currency: 'VND',
        hotelId: 'hotel-1',
      },
    };
    const prisma = source({
      payments: [
        payment,
        {
          ...payment,
          id: 'future-payment',
          paidAt: new Date(AS_OF.getTime() + 86_400_000),
        },
      ],
    });
    expect(await new FraudScanService(prisma as never).scan(AS_OF)).toBe(1);
    const calls = prisma.fraudFlag.create.mock.calls as unknown as Array<
      [
        {
          data: {
            reasonCodes: string[];
            evidenceRefs: { entityType: string }[];
            featureSummary: object;
          };
        },
      ]
    >;
    const flag = calls[0][0].data;
    expect(flag.reasonCodes).toEqual(['PAYMENT_AMOUNT_MISMATCH']);
    expect(
      flag.evidenceRefs.map((ref: { entityType: string }) => ref.entityType),
    ).toEqual(['PAYMENT', 'BOOKING']);
    expect(flag.featureSummary).toMatchObject({
      paidAmount: '90',
      expectedAmount: '100',
    });
    expect(Object.keys(prisma.payment)).toEqual(['findMany']);
  });

  it('keeps negative reviews alone and flags repeated text across hotels without storing its content', async () => {
    const review = (id: string, hotelId: string) => ({
      id,
      userId: 'user-1',
      hotelId,
      comment: 'Phòng quá ồn và tôi không ngủ được',
      createdAt: AS_OF,
    });
    const prisma = source({
      reviews: [review('r1', 'h1'), review('r2', 'h2')],
    });
    const scanner = new FraudScanService(prisma as never);
    expect(await scanner.scan(AS_OF)).toBe(0);
    prisma.review.findMany.mockResolvedValue([
      review('r1', 'h1'),
      review('r2', 'h2'),
      review('r3', 'h3'),
    ]);
    expect(await scanner.scan(AS_OF)).toBe(1);
    const calls = prisma.fraudFlag.create.mock.calls as unknown as Array<
      [{ data: { reasonCodes: string[] } }]
    >;
    const flag = calls[0][0].data;
    expect(flag.reasonCodes).toEqual(['REVIEW_COPY_BURST']);
    expect(JSON.stringify(flag)).not.toContain('Phòng quá ồn');
  });

  it('does not overwrite a false-positive decision during a later scan', async () => {
    const prisma = source({
      payments: [
        {
          id: 'payment-1',
          bookingId: 'booking-1',
          amount: new Prisma.Decimal(90),
          currency: 'VND',
          paidAt: AS_OF,
          succeededAt: null,
          createdAt: AS_OF,
          updatedAt: AS_OF,
          booking: {
            totalAmount: new Prisma.Decimal(100),
            currency: 'VND',
            hotelId: 'hotel-1',
          },
        },
      ],
    });
    prisma.fraudFlag.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.fraudFlag.findUnique.mockResolvedValue({
      status: FraudFlagStatus.FALSE_POSITIVE,
      lastEvaluatedAt: AS_OF,
    });
    expect(await new FraudScanService(prisma as never).scan(AS_OF)).toBe(1);
    expect(prisma.fraudFlag.updateMany).not.toHaveBeenCalled();
  });

  it('collapses two concurrent scans of the same payment after the unique-key conflict', async () => {
    const prisma = source({
      payments: [
        {
          id: 'payment-1',
          bookingId: 'booking-1',
          amount: new Prisma.Decimal(90),
          currency: 'VND',
          paidAt: AS_OF,
          succeededAt: null,
          createdAt: AS_OF,
          updatedAt: AS_OF,
          booking: {
            totalAmount: new Prisma.Decimal(100),
            currency: 'VND',
            hotelId: 'hotel-1',
          },
        },
      ],
    });
    let stored: Prisma.FraudFlagCreateArgs['data'] | undefined;
    prisma.fraudFlag.create.mockImplementation(
      (input: Prisma.FraudFlagCreateArgs) => {
        if (!stored) {
          stored = input.data;
          return Promise.resolve({ id: 'flag-1' });
        }
        return Promise.reject(
          new Prisma.PrismaClientKnownRequestError('duplicate', {
            code: 'P2002',
            clientVersion: 'test',
          }),
        );
      },
    );
    prisma.fraudFlag.findUnique.mockImplementation(() =>
      Promise.resolve({
        ...stored,
        id: 'flag-1',
        status: FraudFlagStatus.OPEN,
        revision: 1,
      }),
    );
    const [first, second] = await Promise.all([
      new FraudScanService(prisma as never).scan(AS_OF),
      new FraudScanService(prisma as never).scan(AS_OF),
    ]);
    expect([first, second]).toEqual([1, 1]);
    expect(prisma.fraudFlag.create).toHaveBeenCalledTimes(2);
    expect(prisma.fraudFlagEvent.create).not.toHaveBeenCalled();
    expect(prisma.fraudFlag.updateMany).toHaveBeenCalledTimes(1);
  });
});
