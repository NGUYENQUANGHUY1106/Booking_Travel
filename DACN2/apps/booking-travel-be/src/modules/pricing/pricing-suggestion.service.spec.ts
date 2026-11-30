import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  HotelStatus,
  Prisma,
  RoomPricingRuleKind,
  RoomStatus,
  UserRole,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import * as inventory from '../rooms/inventory';
import { PricingService } from './pricing.service';
import { PricingSuggestionService } from './pricing-suggestion.service';
import { pricingDates } from './pricing.domain';

const owner: AuthenticatedUser = {
  id: 'owner-a',
  role: UserRole.HOTEL_OWNER,
  permissions: [],
};

describe('PricingSuggestionService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('uses each effective night, counts confirmed bookings only and never writes a price while generating', async () => {
    const room = {
      id: 'room-a',
      hotelId: 'hotel-a',
      basePrice: new Prisma.Decimal(1_000_000),
      currency: 'VND',
      quantity: 2,
      pricingVersion: 3,
      status: RoomStatus.ACTIVE,
      hotel: { ownerId: owner.id, status: HotelStatus.APPROVED },
    };
    const create = jest
      .fn()
      .mockImplementation(({ data }: { data: { nights: unknown } }) => ({
        id: 'suggestion-a',
        status: 'CREATED',
        generatedAt: new Date(),
        expiresAt: new Date(),
        pricingVersion: 3,
        nights: data.nights,
      }));
    const prisma = {
      room: { findFirst: jest.fn().mockResolvedValue(room) },
      booking: {
        findMany: jest.fn().mockResolvedValue([
          {
            checkIn: new Date('2099-01-10'),
            checkOut: new Date('2099-01-12'),
            roomCount: 1,
          },
        ]),
        count: jest.fn().mockResolvedValue(0),
      },
      pricingSuggestion: { create },
      roomPricingRule: { create: jest.fn() },
    };
    const pricing = {
      loadRates: jest.fn().mockResolvedValue([
        {
          date: '2099-01-10',
          price: new Prisma.Decimal(1_000_000),
          source: 'BASE',
        },
        {
          date: '2099-01-11',
          price: new Prisma.Decimal(1_200_000),
          source: 'WEEKEND',
        },
      ]),
    };
    jest.spyOn(inventory, 'loadInventoryDays').mockResolvedValue([
      {
        date: '2099-01-10',
        totalRooms: 2,
        effectiveCapacity: 2,
        sellableOverride: null,
        booked: 1,
        blocked: 0,
        available: 1,
        oversold: false,
      },
      {
        date: '2099-01-11',
        totalRooms: 2,
        effectiveCapacity: 2,
        sellableOverride: null,
        booked: 1,
        blocked: 0,
        available: 1,
        oversold: false,
      },
    ]);
    const service = new PricingSuggestionService(
      prisma as unknown as PrismaService,
      pricing as unknown as PricingService,
    );
    const result = await service.generate(
      owner,
      'hotel-a',
      'room-a',
      '2099-01-10',
      '2099-01-12',
    );
    expect(result.nights.map((night) => night.currentPrice)).toEqual([
      '1000000',
      '1200000',
    ]);
    expect(result.nights.map((night) => night.confirmedRooms)).toEqual([1, 1]);
    expect(result.nights[0].confidence).toBe('LOW');
    expect(JSON.stringify(prisma.booking.findMany.mock.calls)).toContain(
      'CONFIRMED',
    );
    expect(JSON.stringify(prisma.booking.findMany.mock.calls)).toContain(
      'CHECKED_IN',
    );
    expect(prisma.roomPricingRule.create).not.toHaveBeenCalled();
  });

  it('blocks a different owner before reading room prices or business data', async () => {
    const prisma = {
      room: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ hotel: { ownerId: 'owner-b' } }),
      },
      booking: { findMany: jest.fn() },
    };
    const pricing = { loadRates: jest.fn() };
    const service = new PricingSuggestionService(
      prisma as unknown as PrismaService,
      pricing as unknown as PricingService,
    );
    await expect(
      service.generate(owner, 'hotel-b', 'room-b', '2099-01-10', '2099-01-11'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(pricing.loadRates).not.toHaveBeenCalled();
    expect(prisma.booking.findMany).not.toHaveBeenCalled();
  });

  it('persists expiry on read when the room price changed since generation', async () => {
    const suggestion = {
      id: 'suggestion-a',
      status: 'CREATED',
      pricingVersion: 3,
      expiresAt: new Date('2099-01-12'),
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
      room: {
        findFirst: jest.fn().mockResolvedValue({
          hotel: { ownerId: owner.id },
          pricingVersion: 4,
        }),
      },
      pricingSuggestion: {
        findFirst: jest.fn().mockResolvedValue(suggestion),
        update: jest
          .fn()
          .mockResolvedValue({ ...suggestion, status: 'EXPIRED' }),
      },
    };
    const prisma = {
      $transaction: jest.fn((run: (database: typeof tx) => Promise<unknown>) =>
        run(tx),
      ),
    };
    const service = new PricingSuggestionService(
      prisma as unknown as PrismaService,
      {} as PricingService,
    );
    const result = await service.get(owner, 'hotel-a', 'room-a', suggestion.id);
    expect(result.status).toBe('EXPIRED');
    expect(result.stale).toBe(true);
    expect(tx.pricingSuggestion.update).toHaveBeenCalledTimes(1);
  });
});

describe('PricingService suggestion apply', () => {
  afterEach(() => jest.restoreAllMocks());

  it('rejects another owner before looking up or applying a suggestion', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
      room: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ hotel: { ownerId: 'owner-b' } }),
      },
      pricingSuggestion: { findFirst: jest.fn() },
      roomPricingRule: { create: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((run: (database: typeof tx) => Promise<unknown>) =>
        run(tx),
      ),
    };
    const service = new PricingService(prisma as unknown as PrismaService);
    await expect(
      service.applySuggestion(
        owner,
        'hotel-b',
        'room-b',
        'suggestion-b',
        [{ date: '2099-01-10', price: '950000' }],
        'request-123',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.pricingSuggestion.findFirst).not.toHaveBeenCalled();
    expect(tx.roomPricingRule.create).not.toHaveBeenCalled();
  });

  it('applies two confirmed nights atomically through effective pricing and keeps a retry idempotent', async () => {
    const room = {
      id: 'room-a',
      hotelId: 'hotel-a',
      basePrice: new Prisma.Decimal(1_000_000),
      currency: 'VND',
      quantity: 2,
      pricingVersion: 3,
      status: RoomStatus.ACTIVE,
      hotel: { ownerId: owner.id, status: HotelStatus.APPROVED },
    };
    const existingRule = {
      id: 'old-date-rule',
      roomId: room.id,
      kind: RoomPricingRuleKind.DATE,
      startDate: new Date('2099-01-11'),
      endDateExclusive: new Date('2099-01-12'),
      price: new Prisma.Decimal(1_200_000),
      active: true,
    };
    const rules = [existingRule];
    const suggestion = {
      id: 'suggestion-a',
      status: 'CREATED',
      pricingVersion: 3,
      expiresAt: new Date('2099-01-12'),
      startDate: new Date('2099-01-10'),
      endDateExclusive: new Date('2099-01-12'),
      applyRequestId: null as string | null,
      appliedRuleIds: [] as string[],
      nights: [
        {
          date: '2099-01-10',
          currentPrice: '1000000',
          suggestedPrice: '950000',
          sellableRooms: 2,
          confirmedRooms: 1,
          canApply: true,
        },
        {
          date: '2099-01-11',
          currentPrice: '1200000',
          suggestedPrice: '1260000',
          sellableRooms: 2,
          confirmedRooms: 1,
          canApply: true,
        },
      ],
    };
    const createRule = jest
      .fn()
      .mockImplementation(({ data }: { data: typeof existingRule }) => {
        const created = { ...data, id: 'new-date-rule', active: true };
        rules.push(created);
        return created;
      });
    const updateRule = jest
      .fn()
      .mockImplementation(({ data }: { data: { price: Prisma.Decimal } }) => {
        existingRule.price = data.price;
        return existingRule;
      });
    const auditCreate = jest.fn().mockResolvedValue({ id: 'audit-a' });
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
      room: {
        findFirst: jest.fn().mockResolvedValue(room),
        update: jest.fn().mockImplementation(() => {
          room.pricingVersion += 1;
          return room;
        }),
      },
      pricingSuggestion: {
        findFirst: jest
          .fn()
          .mockImplementation(
            ({ where }: { where: { id?: string | { not: string } } }) =>
              typeof where.id === 'string' ? suggestion : null,
          ),
        update: jest.fn().mockImplementation(
          ({
            data,
          }: {
            data: {
              status: string;
              applyRequestId: string;
              appliedRuleIds: string[];
            };
          }) => Object.assign(suggestion, data),
        ),
      },
      roomPricingRule: {
        findMany: jest.fn().mockImplementation(() => [...rules]),
        create: createRule,
        update: updateRule,
      },
      booking: {
        findMany: jest.fn().mockResolvedValue([
          {
            checkIn: new Date('2099-01-10'),
            checkOut: new Date('2099-01-12'),
            roomCount: 1,
          },
        ]),
      },
      roomPricingAudit: { create: auditCreate },
    };
    const prisma = {
      $transaction: jest.fn((run: (database: typeof tx) => Promise<unknown>) =>
        run(tx),
      ),
    };
    jest.spyOn(inventory, 'loadInventoryDays').mockResolvedValue([
      {
        date: '2099-01-10',
        totalRooms: 2,
        effectiveCapacity: 2,
        sellableOverride: null,
        booked: 1,
        blocked: 0,
        available: 1,
        oversold: false,
      },
      {
        date: '2099-01-11',
        totalRooms: 2,
        effectiveCapacity: 2,
        sellableOverride: null,
        booked: 1,
        blocked: 0,
        available: 1,
        oversold: false,
      },
    ]);
    const service = new PricingService(prisma as unknown as PrismaService);
    const confirmed = suggestion.nights.map((night) => ({
      date: night.date,
      price: night.suggestedPrice,
    }));
    const result = await service.applySuggestion(
      owner,
      'hotel-a',
      'room-a',
      suggestion.id,
      confirmed,
      'request-123',
    );
    expect(result.status).toBe('APPLIED');
    expect(room.pricingVersion).toBe(4);
    const effective = await service.loadRates(
      tx as unknown as PrismaService,
      room.id,
      room.basePrice,
      pricingDates('2099-01-10', '2099-01-12'),
    );
    expect(effective.map((rate) => rate.price.toFixed(0))).toEqual([
      '950000',
      '1260000',
    ]);
    expect(createRule).toHaveBeenCalledTimes(1);
    expect(updateRule).toHaveBeenCalledTimes(1);
    expect(auditCreate).toHaveBeenCalledTimes(1);
    const retry = await service.applySuggestion(
      owner,
      'hotel-a',
      'room-a',
      suggestion.id,
      confirmed,
      'request-123',
    );
    expect(retry.status).toBe('APPLIED');
    expect(createRule).toHaveBeenCalledTimes(1);
    expect(auditCreate).toHaveBeenCalledTimes(1);
  });

  it('rejects an outdated pricing version before writing any price rule', async () => {
    const room = {
      id: 'room-a',
      hotelId: 'hotel-a',
      basePrice: new Prisma.Decimal(1_000_000),
      currency: 'VND',
      quantity: 2,
      pricingVersion: 4,
      status: RoomStatus.ACTIVE,
      hotel: { ownerId: owner.id, status: HotelStatus.APPROVED },
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
      room: { findFirst: jest.fn().mockResolvedValue(room), update: jest.fn() },
      pricingSuggestion: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'suggestion-a',
            status: 'CREATED',
            pricingVersion: 3,
            expiresAt: new Date('2099-01-10'),
          })
          .mockResolvedValueOnce(null),
      },
      roomPricingRule: { create: jest.fn(), update: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((run: (database: unknown) => Promise<unknown>) =>
        run(tx),
      ),
    };
    const service = new PricingService(prisma as unknown as PrismaService);
    await expect(
      service.applySuggestion(
        owner,
        'hotel-a',
        'room-a',
        'suggestion-a',
        [{ date: '2099-01-10', price: '1050000' }],
        'request-123',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.roomPricingRule.create).not.toHaveBeenCalled();
    expect(tx.room.update).not.toHaveBeenCalled();
  });
});
