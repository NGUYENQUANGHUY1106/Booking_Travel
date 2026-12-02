import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FraudFlagStatus,
  FraudSeverity,
  FraudTargetType,
  Prisma,
  UserStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { DetectorId, FRAUD_RULES } from './fraud.rules';
import { FraudNoticeService } from './fraud-notice.service';

export type FraudListQuery = {
  status?: FraudFlagStatus;
  severity?: FraudSeverity;
  targetType?: FraudTargetType;
  detectorId?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
};

@Injectable()
export class AdminFraudService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notices: FraudNoticeService,
  ) {}

  async list(query: FraudListQuery) {
    const page = Math.max(1, Math.trunc(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 20)));
    const from = query.from
      ? new Date(
          /^\d{4}-\d{2}-\d{2}$/.test(query.from)
            ? `${query.from}T00:00:00.000+07:00`
            : query.from,
        )
      : undefined;
    const to = query.to
      ? new Date(
          /^\d{4}-\d{2}-\d{2}$/.test(query.to)
            ? `${query.to}T23:59:59.999+07:00`
            : query.to,
        )
      : undefined;
    if (
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime()))
    )
      throw new BadRequestException('Khoảng thời gian không hợp lệ.');
    if (from && to && from > to)
      throw new BadRequestException(
        'Thời điểm bắt đầu phải trước thời điểm kết thúc.',
      );
    const search = query.search?.trim();
    const where: Prisma.FraudFlagWhereInput = {
      status: query.status,
      severity: query.severity,
      targetType: query.targetType,
      detectorId: query.detectorId,
      generatedAt: from || to ? { gte: from, lte: to } : undefined,
      ...(search
        ? {
            OR: [
              { targetId: { contains: search, mode: 'insensitive' as const } },
              { bookingId: { contains: search, mode: 'insensitive' as const } },
              { paymentId: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [total, open, items] = await this.prisma.$transaction([
      this.prisma.fraudFlag.count({ where }),
      this.prisma.fraudFlag.count({
        where: {
          status: { in: [FraudFlagStatus.OPEN, FraudFlagStatus.REVIEWED] },
        },
      }),
      this.prisma.fraudFlag.findMany({
        where,
        orderBy: [
          { severity: 'desc' },
          { generatedAt: 'desc' },
          { id: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          targetType: true,
          targetId: true,
          hotelId: true,
          bookingId: true,
          paymentId: true,
          detectorId: true,
          score: true,
          severity: true,
          reasonCodes: true,
          status: true,
          generatedAt: true,
          dataAsOf: true,
          revision: true,
        },
      }),
    ]);
    return { items, total, open, page, limit };
  }

  async detail(id: string, actor: AuthenticatedUser) {
    const flag = await this.prisma.fraudFlag.findUnique({
      where: { id },
      include: { events: { orderBy: { createdAt: 'desc' }, take: 100 } },
    });
    if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
    const sourceAvailable =
      flag.targetType === FraudTargetType.PAYMENT
        ? Boolean(
            await this.prisma.payment.findUnique({
              where: { id: flag.targetId },
              select: { id: true },
            }),
          )
        : flag.targetType === FraudTargetType.REVIEW
          ? Boolean(
              await this.prisma.review.findUnique({
                where: { id: flag.targetId },
                select: { id: true },
              }),
            )
          : Boolean(
              await this.prisma.user.findUnique({
                where: { id: flag.targetId },
                select: { id: true },
              }),
            );
    const evidence = Array.isArray(flag.evidenceRefs)
      ? flag.evidenceRefs.filter(
          (ref): ref is { entityType: string; entityId: string } =>
            typeof ref === 'object' &&
            ref !== null &&
            !Array.isArray(ref) &&
            typeof ref.entityType === 'string' &&
            typeof ref.entityId === 'string',
        )
      : [];
    const ids = (entityType: string) =>
      evidence
        .filter((ref) => ref.entityType === entityType)
        .map((ref) => ref.entityId);
    const [bookings, payments, reviews, cases] = await Promise.all([
      this.prisma.booking.findMany({
        where: { id: { in: ids('BOOKING') } },
        select: { id: true },
      }),
      this.prisma.payment.findMany({
        where: { id: { in: ids('PAYMENT') } },
        select: { id: true },
      }),
      this.prisma.review.findMany({
        where: { id: { in: ids('REVIEW') } },
        select: { id: true },
      }),
      this.prisma.paymentReconciliationCase.findMany({
        where: { id: { in: ids('PAYMENT_RECONCILIATION_CASE') } },
        select: { id: true },
      }),
    ]);
    const found = new Set([
      ...bookings.map((row) => `BOOKING:${row.id}`),
      ...payments.map((row) => `PAYMENT:${row.id}`),
      ...reviews.map((row) => `REVIEW:${row.id}`),
      ...cases.map((row) => `PAYMENT_RECONCILIATION_CASE:${row.id}`),
    ]);
    const missingEvidence = evidence.filter(
      (ref) => !found.has(`${ref.entityType}:${ref.entityId}`),
    );
    const viewed = await this.prisma.fraudFlagView.findUnique({
      where: { flagId_adminId: { flagId: id, adminId: actor.id } },
    });
    return {
      ...flag,
      viewedByMe: Boolean(viewed),
      sourceAvailable: sourceAvailable && missingEvidence.length === 0,
      missingEvidence,
    };
  }

  async markViewed(id: string, actor: AuthenticatedUser) {
    const flag = await this.prisma.fraudFlag.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
    return this.prisma.fraudFlagView.upsert({
      where: { flagId_adminId: { flagId: id, adminId: actor.id } },
      create: { flagId: id, adminId: actor.id },
      update: {},
    });
  }

  previewVerification(id: string, recipientId: string, purpose: string) {
    return this.notices.preview(id, recipientId, purpose);
  }

  async recipientOptions(id: string) {
    const eligible = await this.notices.eligibleRecipients(id);
    const ids = [...new Set([...eligible.users, ...eligible.owners])];
    const people = await this.prisma.user.findMany({
      where: { id: { in: ids }, isActive: true, status: UserStatus.ACTIVE },
      select: { id: true, fullName: true, role: true },
    });
    return people.map((person) => ({
      ...person,
      kind: eligible.owners.includes(person.id) ? 'OWNER' : 'USER',
    }));
  }

  async noticeHistory(id: string) {
    const exists = await this.prisma.fraudFlag.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Không tìm thấy cảnh báo.');
    return this.prisma.fraudNotice.findMany({
      where: { flagId: id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        eventType: true,
        recipientId: true,
        actorId: true,
        status: true,
        channel: true,
        createdAt: true,
        sentAt: true,
        failedAt: true,
        errorCode: true,
        attempts: true,
      },
    });
  }

  async actionCandidates(id: string) {
    const flag = await this.prisma.fraudFlag.findUnique({ where: { id } });
    if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
    const [hotels, reviews] = await Promise.all([
      flag.hotelId
        ? this.prisma.hotelRestrictionAudit.findMany({
            where: {
              hotelId: flag.hotelId,
              action: { in: ['HIDE', 'SUSPEND'] },
              createdAt: { gte: flag.generatedAt },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { id: true, action: true, createdAt: true },
          })
        : [],
      flag.targetType === FraudTargetType.REVIEW
        ? this.prisma.reviewActionAudit.findMany({
            where: {
              reviewId: flag.targetId,
              action: 'REVIEW_HIDE',
              createdAt: { gte: flag.generatedAt },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { id: true, action: true, createdAt: true },
          })
        : [],
    ]);
    return [
      ...hotels.map((row) => ({ ...row, kind: 'HOTEL_RESTRICTION' as const })),
      ...reviews.map((row) => ({ ...row, kind: 'REVIEW_MODERATION' as const })),
    ];
  }

  async linkAction(
    id: string,
    input: {
      kind: 'HOTEL_RESTRICTION' | 'REVIEW_MODERATION';
      auditId: string;
      revision: number;
    },
    actor: AuthenticatedUser,
  ) {
    const candidates = await this.actionCandidates(id);
    if (
      !candidates.some(
        (row) => row.kind === input.kind && row.id === input.auditId,
      )
    )
      throw new BadRequestException(
        'Không tìm thấy biện pháp hợp lệ từ workflow quản trị.',
      );
    return this.prisma.$transaction(async (tx) => {
      const flag = await tx.fraudFlag.findUnique({ where: { id } });
      if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
      if (
        flag.status !== FraudFlagStatus.CONFIRMED ||
        flag.revision !== input.revision
      )
        throw new ConflictException(
          'Hồ sơ đã thay đổi hoặc chưa được xác nhận.',
        );
      const changed = await tx.fraudFlag.updateMany({
        where: {
          id,
          status: FraudFlagStatus.CONFIRMED,
          revision: input.revision,
        },
        data: { status: FraudFlagStatus.ACTIONED, revision: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException('Hồ sơ đã được Admin khác cập nhật.');
      await tx.fraudFlagEvent.create({
        data: {
          flagId: id,
          actorId: actor.id,
          action: 'ACTION_LINKED',
          detail: { kind: input.kind, auditId: input.auditId },
        },
      });
      return tx.fraudFlag.findUniqueOrThrow({ where: { id } });
    });
  }

  async close(
    id: string,
    input: { reason: string; revision: number },
    actor: AuthenticatedUser,
  ) {
    const reason = input.reason.trim();
    if (reason.length < 10 || reason.length > 500)
      throw new BadRequestException('Lý do đóng phải có từ 10 đến 500 ký tự.');
    return this.prisma.$transaction(async (tx) => {
      const flag = await tx.fraudFlag.findUnique({ where: { id } });
      if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
      if (
        flag.revision !== input.revision ||
        !(
          [
            FraudFlagStatus.ACTIONED,
            FraudFlagStatus.FALSE_POSITIVE,
          ] as FraudFlagStatus[]
        ).includes(flag.status)
      )
        throw new ConflictException(
          'Chỉ đóng hồ sơ đã có kết luận hoặc biện pháp.',
        );
      const changed = await tx.fraudFlag.updateMany({
        where: { id, revision: input.revision, status: flag.status },
        data: { status: FraudFlagStatus.CLOSED, revision: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException('Hồ sơ đã được Admin khác cập nhật.');
      await tx.fraudFlagEvent.create({
        data: {
          flagId: id,
          actorId: actor.id,
          action: 'CLOSED',
          detail: { reason, previousStatus: flag.status },
        },
      });
      return tx.fraudFlag.findUniqueOrThrow({ where: { id } });
    });
  }

  async requestVerification(
    id: string,
    input: { recipientId: string; purpose: string; revision: number },
    actor: AuthenticatedUser,
  ) {
    const preview = await this.notices.preview(
      id,
      input.recipientId,
      input.purpose,
    );
    return this.prisma.$transaction(async (tx) => {
      const flag = await tx.fraudFlag.findUnique({ where: { id } });
      if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
      if (
        flag.revision !== input.revision ||
        !(
          [
            FraudFlagStatus.OPEN,
            FraudFlagStatus.REVIEWED,
            FraudFlagStatus.CONFIRMED,
          ] as FraudFlagStatus[]
        ).includes(flag.status)
      )
        throw new ConflictException(
          'Hồ sơ đã được cập nhật. Hãy tải lại trước khi gửi.',
        );
      const changed = await tx.fraudFlag.updateMany({
        where: { id, revision: input.revision, status: flag.status },
        data: { revision: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException('Hồ sơ đã được Admin khác cập nhật.');
      const notice = await tx.fraudNotice.create({
        data: {
          flagId: id,
          recipientId: preview.recipientId,
          actorId: actor.id,
          eventType: 'FRAUD_VERIFY_REQUEST',
          idempotencyKey: `${id}:VERIFY:${input.revision}:${preview.recipientId}:1`,
          title: preview.title,
          body: preview.body,
          purpose: preview.purpose,
        },
      });
      await tx.fraudFlagEvent.create({
        data: {
          flagId: id,
          actorId: actor.id,
          action: 'VERIFY_REQUESTED',
          detail: {
            recipientId: preview.recipientId,
            kind: preview.kind,
            noticeId: notice.id,
            purpose: preview.purpose,
          },
        },
      });
      return notice;
    });
  }

  async review(
    id: string,
    input: {
      status: FraudFlagStatus;
      reason: string;
      revision: number;
    },
    actor: AuthenticatedUser,
  ) {
    if (
      !(
        [
          FraudFlagStatus.REVIEWED,
          FraudFlagStatus.CONFIRMED,
          FraudFlagStatus.FALSE_POSITIVE,
        ] as FraudFlagStatus[]
      ).includes(input.status)
    )
      throw new BadRequestException('Kết luận không hợp lệ.');
    const reason = input.reason.trim();
    if (reason.length < 10 || reason.length > 500)
      throw new BadRequestException('Lý do phải có từ 10 đến 500 ký tự.');
    return this.prisma.$transaction(async (tx) => {
      const flag = await tx.fraudFlag.findUnique({ where: { id } });
      if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
      if (
        flag.status === input.status &&
        (input.status === FraudFlagStatus.REVIEWED
          ? flag.assigneeId === actor.id
          : flag.reviewerId === actor.id && flag.conclusion === reason) &&
        flag.revision === input.revision + 1
      )
        return flag;
      if (
        !(
          [FraudFlagStatus.OPEN, FraudFlagStatus.REVIEWED] as FraudFlagStatus[]
        ).includes(flag.status) ||
        (flag.status === FraudFlagStatus.REVIEWED &&
          input.status === FraudFlagStatus.REVIEWED) ||
        flag.revision !== input.revision
      )
        throw new ConflictException(
          'Cảnh báo đã được người khác xử lý hoặc đánh giá lại.',
        );
      const updated = await tx.fraudFlag.updateMany({
        where: { id, status: flag.status, revision: input.revision },
        data: {
          status: input.status,
          ...(input.status === FraudFlagStatus.REVIEWED
            ? { assigneeId: actor.id, claimedAt: new Date() }
            : {
                reviewerId: actor.id,
                reviewedAt: new Date(),
                conclusion: reason,
              }),
          revision: { increment: 1 },
        },
      });
      if (updated.count !== 1)
        throw new ConflictException('Cảnh báo đã được người khác xử lý.');
      await tx.fraudFlagEvent.create({
        data: {
          flagId: id,
          action: input.status,
          actorId: actor.id,
          detail: { reason, previousStatus: flag.status },
        },
      });
      if (input.status === FraudFlagStatus.FALSE_POSITIVE) {
        const contacted = await tx.fraudNotice.findMany({
          where: {
            flagId: id,
            eventType: 'FRAUD_VERIFY_REQUEST',
            status: 'SENT',
          },
          distinct: ['recipientId'],
          select: { recipientId: true },
        });
        if (contacted.length)
          await tx.fraudNotice.createMany({
            data: contacted.map(({ recipientId }) => ({
              flagId: id,
              recipientId,
              actorId: actor.id,
              eventType: 'FRAUD_VERIFY_RESOLVED',
              idempotencyKey: `${id}:RESOLVED:${input.revision}:${recipientId}:1`,
              title: 'Yêu cầu xác minh đã được xử lý',
              body: 'Yêu cầu xác minh trước đây đã được xử lý. Bạn không cần thực hiện thêm thao tác.',
            })),
            skipDuplicates: true,
          });
      }
      return tx.fraudFlag.findUniqueOrThrow({ where: { id } });
    });
  }

  async configs() {
    const saved = await this.prisma.fraudDetectorConfig.findMany();
    return (Object.keys(FRAUD_RULES) as DetectorId[]).map((id) => ({
      id,
      enabled: saved.find((entry) => entry.id === id)?.enabled ?? true,
      ruleVersion: FRAUD_RULES[id].version,
    }));
  }

  async setConfig(id: string, enabled: boolean, actor: AuthenticatedUser) {
    if (!(id in FRAUD_RULES))
      throw new NotFoundException('Không tìm thấy bộ phát hiện.');
    const ruleVersion = FRAUD_RULES[id as DetectorId].version;
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.fraudDetectorConfig.findUnique({
        where: { id },
      });
      if ((current?.enabled ?? true) === enabled)
        return current ?? { id, enabled, ruleVersion };
      const result = await tx.fraudDetectorConfig.upsert({
        where: { id },
        create: { id, enabled, ruleVersion, updatedById: actor.id },
        update: { enabled, ruleVersion, updatedById: actor.id },
      });
      await tx.fraudDetectorConfigEvent.create({
        data: { detectorId: id, enabled, actorId: actor.id },
      });
      return result;
    });
  }

  async metrics() {
    const [
      byStatus,
      byDetector,
      byNoticeStatus,
      reviewTime,
      lastScan,
      failedScans24h,
    ] = await Promise.all([
      this.prisma.fraudFlag.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.fraudFlag.groupBy({
        by: ['detectorId'],
        _count: { id: true },
      }),
      this.prisma.fraudNotice.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.$queryRaw<{ hours: number | null }[]>`
        SELECT AVG(EXTRACT(EPOCH FROM ("reviewedAt" - "generatedAt")) / 3600)::double precision AS "hours"
        FROM "FraudFlag"
        WHERE "status" IN ('CONFIRMED', 'FALSE_POSITIVE') AND "reviewedAt" IS NOT NULL
      `,
      this.prisma.fraudScanRun.findFirst({
        orderBy: { startedAt: 'desc' },
        select: {
          startedAt: true,
          finishedAt: true,
          status: true,
          flagsCount: true,
          errorCode: true,
        },
      }),
      this.prisma.fraudScanRun.count({
        where: {
          status: 'FAILED',
          startedAt: { gte: new Date(Date.now() - 86_400_000) },
        },
      }),
    ]);
    const count = (status: FraudFlagStatus) =>
      byStatus.find((row) => row.status === status)?._count.id ?? 0;
    const decided =
      count(FraudFlagStatus.CONFIRMED) + count(FraudFlagStatus.FALSE_POSITIVE);
    return {
      byStatus,
      byDetector,
      byNoticeStatus,
      confirmedRate: decided
        ? count(FraudFlagStatus.CONFIRMED) / decided
        : null,
      falsePositiveRate: decided
        ? count(FraudFlagStatus.FALSE_POSITIVE) / decided
        : null,
      averageReviewHours: reviewTime[0]?.hours ?? null,
      lastScan,
      failedScans24h,
      engine: 'RULES_ONLY',
      modelAvailable: false,
    };
  }
}
