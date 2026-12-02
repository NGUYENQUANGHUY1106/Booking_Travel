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
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { DetectorId, FRAUD_RULES } from './fraud.rules';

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
  constructor(private readonly prisma: PrismaService) {}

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
      this.prisma.fraudFlag.count({ where: { status: FraudFlagStatus.OPEN } }),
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
    await this.prisma.fraudFlagEvent.create({
      data: { flagId: id, action: 'VIEWED', actorId: actor.id },
    });
    return {
      ...flag,
      sourceAvailable: sourceAvailable && missingEvidence.length === 0,
      missingEvidence,
    };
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
        flag.reviewerId === actor.id &&
        flag.conclusion === reason &&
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
          reviewerId: actor.id,
          reviewedAt: new Date(),
          conclusion: reason,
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
    const [byStatus, byDetector, reviewTime, lastScan, failedScans24h] =
      await Promise.all([
        this.prisma.fraudFlag.groupBy({ by: ['status'], _count: { id: true } }),
        this.prisma.fraudFlag.groupBy({
          by: ['detectorId'],
          _count: { id: true },
        }),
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
