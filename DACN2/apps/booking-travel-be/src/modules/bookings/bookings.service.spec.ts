import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { BookingStatus, Prisma, RoomStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../../common/authorization/audit.service';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { BookingsService } from './bookings.service';
import { PricingService } from '../pricing/pricing.service';
import { BookingQuoteToken, policyFingerprint } from './booking-quote-token';
import { inventoryRange } from '../rooms/inventory';

describe('BookingsService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-16T00:00:00.000Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  type CapturedBookingData = {
    nights: number;
    pricePerNight: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    hotelId: string;
    hotelNameSnapshot: string;
    hotelAddressSnapshot: string;
    roomNameSnapshot: string;
    roomTypeSnapshot: string;
    status: BookingStatus;
    nightlyRatesSnapshot: { date: string; price: string; source: string }[];
  };

  const input = {
    roomId: 'room-1',
    checkIn: '2026-12-10',
    checkOut: '2026-12-13',
    adults: 2,
    roomCount: 2,
    guestName: 'Nguyễn Văn A',
    guestEmail: 'guest@example.com',
  };

  function createSubject(
    reservedRoomCount: number,
    reservations?: { checkIn: Date; checkOut: Date; roomCount: number }[],
    pricingRules: {
      id: string;
      kind: 'DATE';
      startDate: Date;
      endDateExclusive: Date;
      price: Prisma.Decimal;
      active: boolean;
    }[] = [],
  ) {
    const createdBooking = { id: 'booking-1' };
    let capturedData: CapturedBookingData | undefined;
    const transaction = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ hotelId: 'hotel-1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ now: new Date('2026-11-16T00:00:00.000Z') }])
        .mockResolvedValueOnce([
          { deadline: new Date('2026-11-16T00:15:00.000Z') },
        ])
        .mockResolvedValue([]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      room: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'room-1',
          name: 'Deluxe Sea View',
          type: 'DLX-SEA',
          hotelId: 'hotel-1',
          quantity: 4,
          capacityAdults: 2,
          capacityChildren: 1,
          basePrice: new Prisma.Decimal(1_450_000),
          currency: 'VND',
          status: RoomStatus.ACTIVE,
          hotel: {
            id: 'hotel-1',
            name: 'Blue Hotel',
            addressLine: '1 Đường Biển',
            ward: null,
            district: 'Sơn Trà',
            city: 'Đà Nẵng',
            province: 'Đà Nẵng',
          },
        }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }),
      },
      booking: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue(
          reservations ?? [
            {
              checkIn: new Date('2026-12-10'),
              checkOut: new Date('2026-12-13'),
              roomCount: reservedRoomCount,
            },
          ],
        ),
        create: jest.fn((args: { data: CapturedBookingData }) => {
          capturedData = args.data;
          return Promise.resolve(createdBooking);
        }),
      },
      roomInventoryBlock: { findMany: jest.fn().mockResolvedValue([]) },
      roomInventoryOverride: { findMany: jest.fn().mockResolvedValue([]) },
      roomPricingRule: { findMany: jest.fn().mockResolvedValue(pricingRules) },
    };
    const runTransaction = jest.fn(
      (callback: (client: typeof transaction) => unknown) =>
        Promise.resolve(callback(transaction)),
    );
    const prisma = { $transaction: runTransaction } as unknown as PrismaService;

    return {
      service: new BookingsService(
        prisma,
        {} as AuthorizationService,
        {} as AuditService,
        new PricingService(prisma),
      ),
      transaction,
      runTransaction,
      createdBooking,
      book: async (bookingInput: typeof input) => {
        const rates = await new PricingService(prisma).loadRates(
          transaction as never,
          bookingInput.roomId,
          new Prisma.Decimal(1_450_000),
          inventoryRange(bookingInput.checkIn, bookingInput.checkOut),
        );
        const totalAmount = rates
          .reduce((sum, rate) => sum.add(rate.price), new Prisma.Decimal(0))
          .mul(bookingInput.roomCount ?? 1)
          .toString();
        const issued = new BookingQuoteToken().issue({
          userId: 'user-1',
          sessionId: 'session-1',
          roomId: bookingInput.roomId,
          hotelId: 'hotel-1',
          checkIn: bookingInput.checkIn,
          checkOut: bookingInput.checkOut,
          adults: bookingInput.adults,
          children: 0,
          roomCount: bookingInput.roomCount ?? 1,
          currency: 'VND',
          totalAmount,
          cancellationPolicyHash: policyFingerprint(null),
        });
        return new BookingsService(
          prisma,
          {} as AuthorizationService,
          {} as AuditService,
          new PricingService(prisma),
        ).create(
          {
            id: 'user-1',
            role: UserRole.USER,
            permissions: [],
            sessionId: 'session-1',
          },
          { ...bookingInput, quoteId: issued.quoteId },
        );
      },
      getCapturedData: () => {
        if (!capturedData) throw new Error('Booking data was not captured.');
        return capturedData;
      },
    };
  }

  it('tính tổng tiền từ giá phòng trên server', async () => {
    const { book, createdBooking, getCapturedData, runTransaction } =
      createSubject(1);

    await expect(book(input)).resolves.toEqual(createdBooking);
    expect(runTransaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 15_000,
    });
    const data = getCapturedData();

    expect(data.nights).toBe(3);
    expect(data.pricePerNight.toString()).toBe('1450000');
    expect(data.totalAmount.toString()).toBe('8700000');
    expect(data.hotelId).toBe('hotel-1');
    expect(data.hotelNameSnapshot).toBe('Blue Hotel');
    expect(data.hotelAddressSnapshot).toBe(
      '1 Đường Biển, Sơn Trà, Đà Nẵng, Đà Nẵng',
    );
    expect(data.roomNameSnapshot).toBe('Deluxe Sea View');
    expect(data.roomTypeSnapshot).toBe('DLX-SEA');
    expect(data.status).toBe(BookingStatus.CONFIRMED);
  });

  it('ghi mã và thời gian lỗi transaction khi tạo đơn', async () => {
    const { book, runTransaction } = createSubject(0);
    const error = new Prisma.PrismaClientKnownRequestError(
      'Transaction not found.',
      { code: 'P2028', clientVersion: '6.19.3' },
    );
    runTransaction.mockImplementationOnce(() => {
      jest.advanceTimersByTime(5_100);
      return Promise.reject(error);
    });
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    try {
      await expect(book(input)).rejects.toBe(error);
      expect(logger).toHaveBeenCalledWith({
        event: 'booking.create.transaction_failed',
        code: 'P2028',
        elapsedMs: 5_100,
      });
      expect(runTransaction).toHaveBeenCalledTimes(1);
    } finally {
      logger.mockRestore();
    }
  });

  it('từ chối ngày nhận phòng trong quá khứ trước khi mở transaction', async () => {
    const { book } = createSubject(0);

    await expect(
      book({
        ...input,
        checkIn: '2000-01-01',
        checkOut: '2000-01-02',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('snapshots từng đêm theo rule thay vì nhân giá chuẩn cho mọi đêm', async () => {
    const specific = {
      id: 'rate-11',
      kind: 'DATE' as const,
      startDate: new Date('2026-12-11T00:00:00Z'),
      endDateExclusive: new Date('2026-12-12T00:00:00Z'),
      price: new Prisma.Decimal('1800000'),
      active: true,
    };
    const { book, getCapturedData } = createSubject(0, undefined, [specific]);
    await book(input);
    const booking = getCapturedData();
    expect(booking.nightlyRatesSnapshot.map((rate) => rate.price)).toEqual([
      '1450000',
      '1800000',
      '1450000',
    ]);
    expect(booking.totalAmount.toString()).toBe('9400000');
  });

  it('từ chối khi số phòng còn lại không đủ', async () => {
    const { book, transaction } = createSubject(3);

    await expect(book(input)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('không cộng dồn đặt phòng ở những đêm khác nhau', async () => {
    const { book, createdBooking } = createSubject(0, [
      {
        checkIn: new Date('2026-12-10'),
        checkOut: new Date('2026-12-11'),
        roomCount: 2,
      },
      {
        checkIn: new Date('2026-12-11'),
        checkOut: new Date('2026-12-13'),
        roomCount: 2,
      },
    ]);
    await expect(book(input)).resolves.toEqual(createdBooking);
  });

  it('từ chối số khách vượt sức chứa theo số phòng đặt', async () => {
    const { book, transaction } = createSubject(0);

    await expect(
      book({
        ...input,
        adults: 5,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('từ chối báo giá của phiên khác trước khi mở transaction', async () => {
    const { service, transaction } = createSubject(0);
    const quoteId = new BookingQuoteToken().issue({
      userId: 'user-1',
      sessionId: 'session-1',
      roomId: input.roomId,
      hotelId: 'hotel-1',
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      children: 0,
      roomCount: 2,
      currency: 'VND',
      totalAmount: '8700000',
      cancellationPolicyHash: policyFingerprint(null),
    }).quoteId;
    await expect(
      service.create(
        {
          id: 'user-1',
          role: UserRole.USER,
          permissions: [],
          sessionId: 'other-session',
        },
        { ...input, quoteId },
      ),
    ).rejects.toMatchObject({ response: { code: 'QUOTE_CONTEXT_MISMATCH' } });
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('từ chối giá cũ sau khi Owner đổi giá và không tạo booking', async () => {
    const { service, transaction } = createSubject(0);
    const quoteId = new BookingQuoteToken().issue({
      userId: 'user-1',
      sessionId: 'session-1',
      roomId: input.roomId,
      hotelId: 'hotel-1',
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      children: 0,
      roomCount: 2,
      currency: 'VND',
      totalAmount: '8700000',
      cancellationPolicyHash: policyFingerprint(null),
    }).quoteId;
    transaction.roomPricingRule.findMany.mockResolvedValue([
      {
        id: 'new-rate',
        kind: 'DATE',
        startDate: new Date('2026-12-11'),
        endDateExclusive: new Date('2026-12-12'),
        price: new Prisma.Decimal('1800000'),
        active: true,
      },
    ]);
    await expect(
      service.create(
        {
          id: 'user-1',
          role: UserRole.USER,
          permissions: [],
          sessionId: 'session-1',
        },
        { ...input, quoteId },
      ),
    ).rejects.toMatchObject({ response: { code: 'PRICE_CHANGED' } });
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('cho owner xem danh sách booking cá nhân ở khách sạn khác khi lọc chính mình', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const assertHotelOwner = jest.fn();
    const service = new BookingsService(
      { booking: { findMany } } as unknown as PrismaService,
      { assertHotelOwner } as unknown as AuthorizationService,
      {} as AuditService,
      {} as PricingService,
    );

    await service.list(
      { userId: 'owner-a', hotelId: 'hotel-b' },
      { id: 'owner-a', role: UserRole.HOTEL_OWNER, permissions: [] },
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'owner-a',
          hotelId: 'hotel-b',
          status: undefined,
        },
      }),
    );
    expect(assertHotelOwner).not.toHaveBeenCalled();
  });
});

describe('BookingsService traveler history', () => {
  const traveler = {
    id: 'user-1',
    role: UserRole.USER,
    permissions: [],
  };

  function createHistorySubject(found: unknown[] = []) {
    const findMany = jest.fn().mockResolvedValue(found);
    const findFirst = jest.fn().mockResolvedValue(found[0] ?? null);
    const assertBookingAccess = jest.fn().mockResolvedValue(undefined);
    const service = new BookingsService(
      { booking: { findMany, findFirst } } as unknown as PrismaService,
      { assertBookingAccess } as unknown as AuthorizationService,
      {} as AuditService,
      {} as PricingService,
    );
    return { service, findMany, findFirst, assertBookingAccess };
  }

  it('lists only the authenticated traveler bookings and serves snapshots', async () => {
    const { service, findMany } = createHistorySubject([
      {
        id: 'booking-1',
        status: BookingStatus.CONFIRMED,
        hotelNameSnapshot: 'Tên lúc đặt',
        hotelAddressSnapshot: 'Địa chỉ lúc đặt',
        roomNameSnapshot: 'Phòng lúc đặt',
        roomTypeSnapshot: 'DELUXE',
        hotel: { id: 'hotel-1', ownerId: 'owner-1' },
        room: { id: 'room-1', name: 'Tên mới', type: 'NEW_TYPE' },
        user: { id: 'user-1', fullName: 'Guest', email: 'g@example.com' },
      },
    ]);

    const result = await service.list({}, traveler);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', hotelId: undefined, status: undefined },
      }),
    );
    expect(result[0]).toMatchObject({
      hotel: { name: 'Tên lúc đặt', address: 'Địa chỉ lúc đặt' },
      room: { name: 'Phòng lúc đặt', type: 'DELUXE' },
    });
  });

  it('rejects a traveler trying to list another user bookings', async () => {
    const { service, findMany } = createHistorySubject();
    await expect(service.list({ userId: 'user-2' }, traveler)).rejects.toThrow(
      ForbiddenException,
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it('returns snapshot, latest payment and QR availability in detail', async () => {
    const latestPayment = {
      id: 'payment-1',
      status: 'SUCCESS',
      amount: new Prisma.Decimal('1500000'),
    };
    const { service, findFirst, assertBookingAccess } = createHistorySubject([
      {
        id: 'booking-1',
        status: BookingStatus.CONFIRMED,
        checkIn: new Date('2026-12-10T00:00:00.000Z'),
        checkOut: new Date('2026-12-13T00:00:00.000Z'),
        hotelNameSnapshot: 'Tên lúc đặt',
        hotelAddressSnapshot: 'Địa chỉ lúc đặt',
        roomNameSnapshot: 'Phòng lúc đặt',
        roomTypeSnapshot: 'DELUXE',
        hotel: { id: 'hotel-1', ownerId: 'owner-1' },
        room: { id: 'room-1', name: 'Tên mới', type: 'NEW_TYPE' },
        user: { id: 'user-1', fullName: 'Guest', email: 'g@example.com' },
        payments: [latestPayment],
      },
    ]);

    const result = await service.get('booking-1', traveler);

    expect(assertBookingAccess).toHaveBeenCalledWith(
      'booking-1',
      traveler,
      'read',
    );
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'booking-1', userId: 'user-1' } }),
    );
    expect(result).toMatchObject({
      hotel: { name: 'Tên lúc đặt', address: 'Địa chỉ lúc đặt' },
      room: { name: 'Phòng lúc đặt', type: 'DELUXE' },
      latestPayment,
      qrAvailable: true,
    });
    expect(result.payments).toBeUndefined();
  });
});

describe('BookingsService manual status authorization', () => {
  const owner = {
    id: 'owner-b',
    role: UserRole.HOTEL_OWNER,
    permissions: [],
  };
  const admin = {
    id: 'admin',
    role: UserRole.ADMIN,
    permissions: ['BOOKING_SUPPORT'],
  };

  function createSubject(
    currentStatus: BookingStatus = BookingStatus.CONFIRMED,
  ) {
    const booking = { id: 'booking-b', status: BookingStatus.CHECKED_IN };
    const findUnique = jest.fn().mockResolvedValue({ status: currentStatus });
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findFirst = jest.fn().mockResolvedValue(booking);
    const assertBookingAccess = jest.fn().mockResolvedValue(undefined);
    const recordSuccess = jest.fn();
    const service = new BookingsService(
      {
        booking: { findUnique, updateMany, findFirst },
      } as unknown as PrismaService,
      { assertBookingAccess } as unknown as AuthorizationService,
      { recordSuccess } as unknown as AuditService,
      {} as PricingService,
    );

    return {
      service,
      booking,
      findUnique,
      updateMany,
      assertBookingAccess,
      recordSuccess,
    };
  }

  it('từ chối Owner và Admin tự đặt trạng thái hoàn tiền', async () => {
    const { service, updateMany, assertBookingAccess } = createSubject();

    await expect(
      service.updateStatus('booking-b', owner, {
        status: BookingStatus.REFUNDED,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateStatus('booking-b', admin, {
        status: BookingStatus.REFUND_PENDING,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(assertBookingAccess).toHaveBeenCalledTimes(1);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('không cho Owner tự xác nhận nhận phòng qua endpoint tổng quát', async () => {
    const { service, updateMany } = createSubject();

    await expect(
      service.updateStatus('booking-b', owner, {
        status: BookingStatus.CHECKED_IN,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('không cho Admin bỏ qua quy trình check-in và check-out có audit', async () => {
    for (const status of [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN]) {
      const { service, updateMany } = createSubject(status);
      await expect(
        service.updateStatus('booking-b', admin, {
          status:
            status === BookingStatus.CONFIRMED
              ? BookingStatus.CHECKED_IN
              : BookingStatus.COMPLETED,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(updateMany).not.toHaveBeenCalled();
    }
  });
});
