import { ConflictException } from '@nestjs/common';
import { FraudFlagStatus, UserRole } from '@prisma/client';
import { AdminFraudService } from './admin-fraud.service';

const ACTOR = {
  id: 'admin-1',
  role: UserRole.ADMIN,
  permissions: ['BOOKING_SUPPORT'],
};

describe('AdminFraudService.review', () => {
  function setup(status: FraudFlagStatus = FraudFlagStatus.OPEN) {
    const flag = {
      id: 'flag-1',
      status,
      revision: 1,
      reviewerId: null,
      conclusion: null,
    };
    const tx = {
      fraudFlag: {
        findUnique: jest.fn().mockResolvedValue(flag),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...flag,
          status: FraudFlagStatus.FALSE_POSITIVE,
          revision: 2,
        }),
      },
      fraudFlagEvent: {
        create: jest.fn().mockResolvedValue({ id: 'fraud-event-1' }),
      },
      adminAuditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      fraudNotice: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };
    return { service: new AdminFraudService(prisma as never, {} as never), tx };
  }

  it('records a false-positive decision and audit without mutating account, booking, hotel or payment', async () => {
    const { service, tx } = setup();
    await service.review(
      'flag-1',
      {
        status: FraudFlagStatus.FALSE_POSITIVE,
        reason: 'Đã kiểm tra giao dịch nguồn, số liệu hợp lệ.',
        revision: 1,
      },
      ACTOR,
    );
    expect(tx.fraudFlag.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'flag-1', status: FraudFlagStatus.OPEN, revision: 1 },
      }),
    );
    const eventCalls = tx.fraudFlagEvent.create.mock.calls as unknown as Array<
      [{ data: { actorId: string; action: string } }]
    >;
    expect(eventCalls[0][0].data).toMatchObject({
      actorId: 'admin-1',
      action: FraudFlagStatus.FALSE_POSITIVE,
    });
    const unifiedArgs = tx.adminAuditEvent.create.mock
      .calls as unknown as unknown[][];
    expect(unifiedArgs[0][0]).toMatchObject({
      data: {
        actorId: ACTOR.id,
        entityType: 'FRAUD_FLAG',
        entityId: 'flag-1',
        sourceEventId: 'fraud-event-1',
      },
    });
    expect(Object.keys(tx)).toEqual([
      'fraudFlag',
      'fraudFlagEvent',
      'adminAuditEvent',
      'fraudNotice',
    ]);
  });

  it('allows a reviewed flag to receive a later conclusion', async () => {
    const { service, tx } = setup(FraudFlagStatus.REVIEWED);
    Object.assign(tx, {
      fraudEvidence: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { revision: 1, sourceType: 'BOOKING', sourceId: 'booking-1' },
          ]),
      },
      booking: { findUnique: jest.fn().mockResolvedValue({ id: 'booking-1' }) },
    });
    await service.review(
      'flag-1',
      {
        status: FraudFlagStatus.CONFIRMED,
        reason: 'Đã đối chiếu dữ liệu và xác nhận bất nhất.',
        revision: 1,
      },
      ACTOR,
    );
    expect(tx.fraudFlag.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'flag-1', status: FraudFlagStatus.REVIEWED, revision: 1 },
      }),
    );
  });

  it('does not confirm a case after its source record disappears', async () => {
    const { service, tx } = setup(FraudFlagStatus.REVIEWED);
    Object.assign(tx, {
      fraudEvidence: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { revision: 1, sourceType: 'BOOKING', sourceId: 'missing' },
          ]),
      },
      booking: { findUnique: jest.fn().mockResolvedValue(null) },
    });
    await expect(
      service.review(
        'flag-1',
        {
          status: FraudFlagStatus.CONFIRMED,
          reason: 'Đã kiểm tra bản ghi nguồn và thấy bất nhất.',
          revision: 1,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.fraudFlag.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an outdated decision instead of silently overwriting another admin', async () => {
    const { service, tx } = setup();
    await expect(
      service.review(
        'flag-1',
        {
          status: FraudFlagStatus.CONFIRMED,
          reason: 'Cần điều tra thêm bằng chứng gốc.',
          revision: 0,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.fraudFlagEvent.create).not.toHaveBeenCalled();
  });

  it('does not duplicate an audit entry when the same request is retried', async () => {
    const { service, tx } = setup(FraudFlagStatus.FALSE_POSITIVE);
    tx.fraudFlag.findUnique.mockResolvedValue({
      id: 'flag-1',
      status: FraudFlagStatus.FALSE_POSITIVE,
      revision: 2,
      reviewerId: 'admin-1',
      conclusion: 'Đã đối soát hợp lệ.',
    });
    await service.review(
      'flag-1',
      {
        status: FraudFlagStatus.FALSE_POSITIVE,
        reason: 'Đã đối soát hợp lệ.',
        revision: 1,
      },
      ACTOR,
    );
    expect(tx.fraudFlag.updateMany).not.toHaveBeenCalled();
    expect(tx.fraudFlagEvent.create).not.toHaveBeenCalled();
  });
});

describe('AdminFraudService.list', () => {
  it('includes the full selected day in Vietnam time', async () => {
    const prisma = {
      fraudFlag: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn((queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
      $queryRaw: jest.fn().mockResolvedValue([{ currentAt: new Date() }]),
    };
    await new AdminFraudService(prisma as never, {} as never).list({
      from: '2026-12-02',
      to: '2026-12-02',
    });
    const calls = prisma.fraudFlag.findMany.mock.calls as unknown as Array<
      [{ where: { generatedAt: { gte: Date; lte: Date } } }]
    >;
    expect(calls[0][0].where.generatedAt.gte.toISOString()).toBe(
      '2026-12-01T17:00:00.000Z',
    );
    expect(calls[0][0].where.generatedAt.lte.toISOString()).toBe(
      '2026-12-02T16:59:59.999Z',
    );
  });
});

describe('AdminFraudService.linkAction', () => {
  it('rejects an unrelated audit before changing the case', async () => {
    const flag = {
      id: 'flag-1',
      status: FraudFlagStatus.CONFIRMED,
      revision: 2,
      hotelId: 'hotel-1',
      targetType: 'USER',
      targetId: 'user-1',
      generatedAt: new Date(),
    };
    const prisma = {
      fraudFlag: {
        findUnique: jest.fn().mockResolvedValue(flag),
        updateMany: jest.fn(),
      },
      hotelRestrictionAudit: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    };
    const service = new AdminFraudService(prisma as never, {} as never);
    await expect(
      service.linkAction(
        'flag-1',
        {
          kind: 'HOTEL_RESTRICTION',
          auditId: 'unrelated',
          revision: 2,
        },
        ACTOR,
      ),
    ).rejects.toThrow('Không tìm thấy biện pháp');
    expect(prisma.fraudFlag.updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('links an existing hotel audit without running the restriction again', async () => {
    const flag = {
      id: 'flag-1',
      status: FraudFlagStatus.CONFIRMED,
      revision: 2,
      hotelId: 'hotel-1',
      targetType: 'USER',
      targetId: 'user-1',
      generatedAt: new Date('2026-12-01'),
    };
    const tx = {
      fraudFlag: {
        findUnique: jest.fn().mockResolvedValue(flag),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...flag,
          status: FraudFlagStatus.ACTIONED,
          revision: 3,
        }),
      },
      fraudFlagEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      fraudFlag: { findUnique: jest.fn().mockResolvedValue(flag) },
      hotelRestrictionAudit: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'audit-1', action: 'SUSPEND', createdAt: new Date() },
          ]),
      },
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };
    const service = new AdminFraudService(prisma as never, {} as never);
    await service.linkAction(
      'flag-1',
      {
        kind: 'HOTEL_RESTRICTION',
        auditId: 'audit-1',
        revision: 2,
      },
      ACTOR,
    );
    const updateCall = tx.fraudFlag.updateMany.mock.calls[0] as unknown as [
      { data: { status: FraudFlagStatus; revision: { increment: number } } },
    ];
    expect(updateCall[0].data.status).toBe(FraudFlagStatus.ACTIONED);
    expect(updateCall[0].data.revision).toEqual({ increment: 1 });
    const eventCall = tx.fraudFlagEvent.create.mock.calls[0] as unknown as [
      {
        data: { action: string; detail: { kind: string; auditId: string } };
      },
    ];
    expect(eventCall[0].data.action).toBe('ACTION_LINKED');
    expect(eventCall[0].data.detail).toEqual({
      kind: 'HOTEL_RESTRICTION',
      auditId: 'audit-1',
    });
    expect(Object.keys(prisma)).toEqual([
      'fraudFlag',
      'hotelRestrictionAudit',
      '$transaction',
    ]);
  });
});
