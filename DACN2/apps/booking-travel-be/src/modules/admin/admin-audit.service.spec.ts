import { BadRequestException } from '@nestjs/common';
import { AdminAuditLogService } from './admin-audit.service';

describe('Admin unified audit log', () => {
  const empty = () => ({ findMany: jest.fn().mockResolvedValue([]) });
  const prisma = {
    user: { findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]) },
    adminAuditEvent: empty(),
    adminUserAudit: empty(),
    ownerApplicationAudit: empty(),
    hotelSubmissionAudit: empty(),
    hotelRestrictionAudit: empty(),
    reportModerationAction: empty(),
    reviewActionAudit: empty(),
    refundEvent: empty(),
    fraudFlagEvent: empty(),
    fraudDetectorConfigEvent: empty(),
    platformVoucherAudit: empty(),
  };
  const service = new AdminAuditLogService(prisma as never);
  const at = new Date('2026-12-04T08:00:00Z');

  beforeEach(() => {
    jest.clearAllMocks();
    for (const [key, value] of Object.entries(prisma))
      if (key !== 'user') value.findMany.mockResolvedValue([]);
  });

  it('merges legacy records without duplicating a mirrored transactional event', async () => {
    prisma.adminAuditEvent.findMany.mockResolvedValue([
      {
        id: 'new-1',
        actorId: 'admin-1',
        actorRole: 'ADMIN',
        action: 'SUSPEND',
        entityType: 'USER',
        entityId: 'user-1',
        relatedIds: null,
        before: { status: 'ACTIVE' },
        after: { status: 'SUSPENDED' },
        reason: 'Review',
        requestId: null,
        sourceEventId: 'legacy-1',
        source: 'ADMIN_API',
        outcome: 'SUCCESS',
        schemaVersion: 1,
        createdAt: at,
      },
    ]);
    prisma.adminUserAudit.findMany.mockResolvedValue([
      {
        id: 'legacy-1',
        actorId: 'admin-1',
        targetUserId: 'user-1',
        action: 'SUSPEND',
        oldStatus: 'ACTIVE',
        newStatus: 'SUSPENDED',
        reason: 'Review',
        createdAt: at,
      },
    ]);
    const result = await service.list({
      entityType: 'USER',
      entityId: 'user-1',
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      source: 'ADMIN_API',
      entityType: 'USER',
      entityId: 'user-1',
    });
    const legacyArgs = prisma.adminUserAudit.findMany.mock
      .calls as unknown as unknown[][];
    expect(legacyArgs[0][0]).toMatchObject({
      where: { actorId: { in: ['admin-1'] }, targetUserId: 'user-1' },
    });
  });

  it('rejects invalid date and bounded pagination', async () => {
    await expect(
      service.list({ dateFrom: '2026-02-31' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ page: '21' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
