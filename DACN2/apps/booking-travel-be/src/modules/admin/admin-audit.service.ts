import { BadRequestException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

type Query = {
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  requestId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  limit?: string;
};
type Item = {
  id: string;
  sourceEventId: string | null;
  source: string;
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  relatedIds: unknown;
  before: unknown;
  after: unknown;
  reason: string | null;
  requestId: string | null;
  outcome: string;
  schemaVersion: number;
  createdAt: Date;
};

@Injectable()
export class AdminAuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: Query) {
    const page = Number(query.page ?? 1),
      limit = Number(query.limit ?? 25);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 20 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    )
      throw new BadRequestException('Phân trang không hợp lệ.');
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    for (const date of [query.dateFrom, query.dateTo])
      if (
        date &&
        (!datePattern.test(date) ||
          Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
          new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)
      )
        throw new BadRequestException('Ngày không hợp lệ.');
    const from = query.dateFrom
      ? new Date(`${query.dateFrom}T00:00:00+07:00`)
      : undefined;
    const to = query.dateTo
      ? new Date(`${query.dateTo}T00:00:00+07:00`)
      : undefined;
    if (from && to && from >= to)
      throw new BadRequestException('Khoảng ngày không hợp lệ.');
    const createdAt = { ...(from && { gte: from }), ...(to && { lt: to }) };
    const action = query.action
      ? { contains: query.action, mode: 'insensitive' as const }
      : undefined;
    const actorId = query.actorId?.trim() || undefined;
    const entityId = query.entityId?.trim() || undefined;
    const requestId = query.requestId?.trim() || undefined;
    const type = query.entityType?.trim().toUpperCase();
    const take = page * limit + 1;
    const adminIds = (
      await this.prisma.user.findMany({
        where: { role: UserRole.ADMIN },
        select: { id: true },
      })
    ).map((row) => row.id);
    const adminActor = actorId
      ? { in: adminIds.includes(actorId) ? [actorId] : [] }
      : { in: adminIds };
    const enabled = (entityType: string) => !type || type === entityType;
    const [
      fresh,
      accounts,
      owners,
      submissions,
      restrictions,
      reports,
      reviews,
      refunds,
      flags,
      detectors,
      vouchers,
    ] = await Promise.all([
      this.prisma.adminAuditEvent.findMany({
        where: {
          actorRole: UserRole.ADMIN,
          ...(actorId && { actorId }),
          ...(action && { action }),
          ...(type && { entityType: type }),
          ...(entityId && { entityId }),
          ...(requestId && { requestId }),
          createdAt,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take,
      }),
      enabled('USER') && !requestId
        ? this.prisma.adminUserAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { targetUserId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('OWNER_APPLICATION') && !requestId
        ? this.prisma.ownerApplicationAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { applicationId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('HOTEL')
        ? this.prisma.hotelSubmissionAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { hotelId: entityId }),
              ...(requestId && { requestId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('HOTEL')
        ? this.prisma.hotelRestrictionAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { hotelId: entityId }),
              ...(requestId && { requestId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('REPORT') || enabled('REVIEW')
        ? this.prisma.reportModerationAction.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(type === 'REVIEW' && { reportId: '' }),
              ...(type === 'REPORT' && { reportId: { not: '' } }),
              ...(entityId &&
                (type === 'REVIEW'
                  ? { targetId: entityId }
                  : { reportId: entityId })),
              ...(requestId && { requestId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('REVIEW') && !requestId
        ? this.prisma.reviewActionAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { reviewId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('REFUND_REQUEST') && !requestId
        ? this.prisma.refundEvent.findMany({
            where: {
              actorId: adminActor,
              ...(action && { eventType: action }),
              ...(entityId && { refundRequestId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('FRAUD_FLAG') && !requestId
        ? this.prisma.fraudFlagEvent.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { flagId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('FRAUD_DETECTOR') && !requestId && !action
        ? this.prisma.fraudDetectorConfigEvent.findMany({
            where: {
              actorId: adminActor,
              ...(entityId && { detectorId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      enabled('PLATFORM_VOUCHER') && !requestId
        ? this.prisma.platformVoucherAudit.findMany({
            where: {
              actorId: adminActor,
              ...(action && { action }),
              ...(entityId && { voucherId: entityId }),
              createdAt,
            },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
    ]);
    const items: Item[] = fresh.map((row) => ({ ...row }));
    const add = (
      source: string,
      id: string,
      actor: string,
      eventAction: string,
      entityType: string,
      entity: string,
      at: Date,
      reason: string | null,
      before: unknown,
      after: unknown,
      correlation: string | null = null,
      relatedIds: unknown = null,
    ) =>
      items.push({
        id: `${source}:${id}`,
        sourceEventId: id,
        source,
        actorId: actor,
        actorRole: 'ADMIN',
        action: eventAction,
        entityType,
        entityId: entity,
        relatedIds,
        before,
        after,
        reason,
        requestId: correlation,
        outcome: 'SUCCESS',
        schemaVersion: 1,
        createdAt: at,
      });
    for (const row of accounts)
      add(
        'AdminUserAudit',
        row.id,
        row.actorId,
        row.action,
        'USER',
        row.targetUserId,
        row.createdAt,
        row.reason,
        { status: row.oldStatus },
        { status: row.newStatus },
      );
    for (const row of owners)
      add(
        'OwnerApplicationAudit',
        row.id,
        row.actorId,
        row.action,
        'OWNER_APPLICATION',
        row.applicationId,
        row.createdAt,
        row.reason,
        { status: row.oldStatus },
        { status: row.newStatus },
      );
    for (const row of submissions)
      add(
        'HotelSubmissionAudit',
        row.id,
        row.actorId,
        row.action,
        'HOTEL',
        row.hotelId,
        row.createdAt,
        row.reason,
        { status: row.oldStatus },
        { status: row.newStatus },
        row.requestId,
        { submissionId: row.submissionId },
      );
    for (const row of restrictions)
      add(
        'HotelRestrictionAudit',
        row.id,
        row.actorId,
        row.action,
        'HOTEL',
        row.hotelId,
        row.createdAt,
        row.reason,
        { status: row.beforeStatus, visible: row.beforeVisible },
        { status: row.afterStatus, visible: row.afterVisible },
        row.requestId,
      );
    for (const row of reports)
      add(
        'ReportModerationAction',
        row.id,
        row.actorId,
        row.action,
        row.reportId ? 'REPORT' : 'REVIEW',
        row.reportId || row.targetId,
        row.createdAt,
        row.reason,
        { state: row.beforeState },
        { state: row.afterState },
        row.requestId,
        { targetType: row.targetType, targetId: row.targetId },
      );
    for (const row of reviews)
      add(
        'ReviewActionAudit',
        row.id,
        row.actorId,
        row.action,
        'REVIEW',
        row.reviewId,
        row.createdAt,
        null,
        null,
        null,
      );
    for (const row of refunds)
      add(
        'RefundEvent',
        row.id,
        row.actorId!,
        row.eventType,
        'REFUND_REQUEST',
        row.refundRequestId,
        row.createdAt,
        null,
        null,
        row.detail,
      );
    for (const row of flags)
      add(
        'FraudFlagEvent',
        row.id,
        row.actorId!,
        row.action,
        'FRAUD_FLAG',
        row.flagId,
        row.createdAt,
        typeof row.detail === 'object' &&
          row.detail &&
          !Array.isArray(row.detail) &&
          typeof row.detail.reason === 'string'
          ? row.detail.reason
          : null,
        null,
        row.detail,
      );
    for (const row of detectors)
      add(
        'FraudDetectorConfigEvent',
        row.id,
        row.actorId,
        row.enabled ? 'ENABLE' : 'DISABLE',
        'FRAUD_DETECTOR',
        row.detectorId,
        row.createdAt,
        null,
        null,
        { enabled: row.enabled },
      );
    for (const row of vouchers)
      add(
        'PlatformVoucherAudit',
        row.id,
        row.actorId,
        row.action,
        'PLATFORM_VOUCHER',
        row.voucherId,
        row.createdAt,
        row.reason,
        row.before,
        row.after,
      );
    const mirrored = new Set(
      fresh.map((row) => row.sourceEventId).filter(Boolean),
    );
    const ordered = items
      .filter(
        (row) =>
          !row.sourceEventId ||
          !mirrored.has(row.sourceEventId) ||
          row.source === 'ADMIN_API',
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.id.localeCompare(a.id),
      );
    return {
      items: ordered.slice((page - 1) * limit, page * limit),
      hasMore: ordered.length > page * limit,
      page,
      limit,
      generatedAt: new Date(),
      historyNote:
        'Nhật ký hợp nhất từ các audit nghiệp vụ đang có; các trường cũ không ghi sẽ để trống, không suy diễn.',
    };
  }
}
