import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  BookingStatus,
  FraudFlagStatus,
  FraudTargetType,
  PaymentStatus,
  Prisma,
  UserRole,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  dedupKey,
  DetectorId,
  FRAUD_RULES,
  FraudSignal,
  normalizedReview,
  riskSeverity,
  utcDay,
} from './fraud.rules';

const SCAN_INTERVAL_MS = 5 * 60 * 1000;
const PAGE_SIZE = 500;

@Injectable()
export class FraudScanService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FraudScanService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(
      () => void this.run().catch(() => undefined),
      SCAN_INTERVAL_MS,
    );
    this.timer.unref();
    void this.run().catch(() => undefined);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async run(asOf = new Date()) {
    if (this.running) return { scanned: false, flags: 0 };
    this.running = true;
    const startedAt = new Date();
    try {
      const result = await this.scan(asOf);
      await this.prisma.fraudScanRun.create({
        data: {
          dataAsOf: asOf,
          startedAt,
          finishedAt: new Date(),
          status: 'SUCCESS',
          flagsCount: result,
        },
      });
      return { scanned: true, flags: result };
    } catch (error) {
      const errorCode =
        error instanceof Prisma.PrismaClientKnownRequestError
          ? error.code
          : error instanceof Error
            ? error.name
            : 'UNKNOWN';
      this.logger.error(`Fraud scan failed: ${errorCode}`);
      try {
        await this.prisma.fraudScanRun.create({
          data: {
            dataAsOf: asOf,
            startedAt,
            finishedAt: new Date(),
            status: 'FAILED',
            errorCode,
          },
        });
      } catch {
        this.logger.error('Could not persist fraud scan failure.');
      }
      throw error;
    } finally {
      this.running = false;
    }
  }

  async scan(asOf: Date) {
    if (!Number.isFinite(asOf.getTime())) throw new Error('Invalid as-of time');
    const configs = await this.prisma.fraudDetectorConfig.findMany();
    const enabled = (id: DetectorId) =>
      configs.find((config) => config.id === id)?.enabled ?? true;
    const signals: FraudSignal[] = [];

    if (enabled('BOOKING_EXIT_BURST'))
      signals.push(...(await this.bookingExitBurst(asOf)));
    if (enabled('PAYMENT_AMOUNT_MISMATCH'))
      signals.push(...(await this.paymentMismatch(asOf)));
    if (enabled('PAYMENT_RECONCILIATION'))
      signals.push(...(await this.paymentReconciliation(asOf)));
    if (enabled('REVIEW_COPY_BURST'))
      signals.push(...(await this.reviewCopyBurst(asOf)));

    const uniqueSignals = new Map<string, FraudSignal>();
    for (const signal of signals) {
      const key = dedupKey(signal);
      const previous = uniqueSignals.get(key);
      if (!previous || signal.score > previous.score)
        uniqueSignals.set(key, signal);
    }
    for (const signal of uniqueSignals.values())
      await this.persist(signal, asOf);
    for (const id of Object.keys(FRAUD_RULES) as DetectorId[]) {
      if (enabled(id))
        await this.clearAbsent(
          id,
          asOf,
          [...uniqueSignals.entries()]
            .filter(([, signal]) => signal.detectorId === id)
            .map(([key]) => key),
        );
    }
    return uniqueSignals.size;
  }

  private async bookingExitBurst(asOf: Date): Promise<FraudSignal[]> {
    const rule = FRAUD_RULES.BOOKING_EXIT_BURST;
    const from = new Date(asOf.getTime() - rule.windowMs);
    const rows: {
      id: string;
      userId: string;
      hotelId: string;
      status: BookingStatus;
      updatedAt: Date;
      cancelledAt: Date | null;
    }[] = [];
    for (let skip = 0; ; skip += PAGE_SIZE) {
      const page = await this.prisma.booking.findMany({
        where: {
          OR: [
            {
              status: BookingStatus.CANCELLED,
              cancelledAt: { gte: from, lte: asOf },
            },
            {
              status: BookingStatus.CANCELLED,
              cancelledAt: null,
              updatedAt: { gte: from, lte: asOf },
            },
            {
              status: BookingStatus.EXPIRED,
              updatedAt: { gte: from, lte: asOf },
            },
          ],
          createdAt: { lte: asOf },
          updatedAt: { lte: asOf },
        },
        orderBy: { id: 'asc' },
        skip,
        take: PAGE_SIZE,
        select: {
          id: true,
          userId: true,
          hotelId: true,
          status: true,
          updatedAt: true,
          cancelledAt: true,
        },
      });
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    const byUser = new Map<string, typeof rows>();
    const occurredAt = (row: (typeof rows)[number]) =>
      row.cancelledAt ?? row.updatedAt;
    for (const row of rows)
      byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);

    return [...byUser.entries()]
      .filter(([, group]) => group.length >= rule.minimum)
      .map(([userId, group]) => {
        const ordered = [...group].sort(
          (a, b) => occurredAt(a).getTime() - occurredAt(b).getTime(),
        );
        return {
          detectorId: 'BOOKING_EXIT_BURST',
          dedupBucket: utcDay(occurredAt(ordered[rule.minimum - 1])),
          windowStart: from,
          windowEnd: asOf,
          targetType: FraudTargetType.USER,
          targetId: userId,
          // A burst may span hotels; assigning one owner would misidentify the other party.
          score: Math.min(
            100,
            rule.baseScore + (group.length - rule.minimum) * rule.extraScore,
          ),
          reasonCodes: ['BOOKING_EXIT_BURST'],
          evidenceRefs: ordered.map((row) => ({
            eventId: row.id,
            entityType: 'BOOKING',
            entityId: row.id,
            occurredAt: occurredAt(row).toISOString(),
            source: 'Booking.status',
          })),
          featureSummary: {
            exitedBookings: group.length,
            cancelled: group.filter(
              (row) => row.status === BookingStatus.CANCELLED,
            ).length,
            expired: group.filter((row) => row.status === BookingStatus.EXPIRED)
              .length,
            windowHours: rule.windowMs / 3_600_000,
          },
        };
      });
  }

  private async paymentMismatch(asOf: Date): Promise<FraudSignal[]> {
    const rows = await this.prisma.payment.findMany({
      where: {
        status: { in: [PaymentStatus.PAID, PaymentStatus.SUCCESS] },
        createdAt: { lte: asOf },
        updatedAt: { lte: asOf },
      },
      select: {
        id: true,
        bookingId: true,
        amount: true,
        currency: true,
        paidAt: true,
        succeededAt: true,
        createdAt: true,
        updatedAt: true,
        booking: {
          select: { totalAmount: true, currency: true, hotelId: true },
        },
      },
    });
    return rows
      .filter(
        (row) =>
          (row.paidAt ?? row.succeededAt ?? row.createdAt) <= asOf &&
          (!row.amount.equals(row.booking.totalAmount) ||
            row.currency !== row.booking.currency),
      )
      .map((row) => ({
        detectorId: 'PAYMENT_AMOUNT_MISMATCH',
        dedupBucket: utcDay(row.paidAt ?? row.succeededAt ?? row.createdAt),
        windowStart: row.paidAt ?? row.succeededAt ?? row.createdAt,
        windowEnd: row.paidAt ?? row.succeededAt ?? row.createdAt,
        targetType: FraudTargetType.PAYMENT,
        targetId: row.id,
        hotelId: row.booking.hotelId,
        bookingId: row.bookingId,
        paymentId: row.id,
        score: FRAUD_RULES.PAYMENT_AMOUNT_MISMATCH.baseScore,
        reasonCodes: ['PAYMENT_AMOUNT_MISMATCH'],
        evidenceRefs: [
          {
            eventId: row.id,
            entityType: 'PAYMENT',
            entityId: row.id,
            occurredAt: row.updatedAt.toISOString(),
            source: 'Payment.amount',
          },
          {
            eventId: row.bookingId,
            entityType: 'BOOKING',
            entityId: row.bookingId,
            occurredAt: row.updatedAt.toISOString(),
            source: 'Booking.totalAmount',
          },
        ],
        featureSummary: {
          paidAmount: row.amount.toString(),
          expectedAmount: row.booking.totalAmount.toString(),
          currency: row.currency,
          bookingCurrency: row.booking.currency,
        },
      }));
  }

  private async paymentReconciliation(asOf: Date): Promise<FraudSignal[]> {
    const cases = await this.prisma.paymentReconciliationCase.findMany({
      where: { status: 'OPEN', createdAt: { lte: asOf } },
      select: {
        id: true,
        paymentId: true,
        createdAt: true,
        payment: {
          select: {
            bookingId: true,
            booking: { select: { hotelId: true } },
          },
        },
      },
    });
    const grouped = new Map<string, typeof cases>();
    for (const item of cases)
      grouped.set(item.paymentId, [
        ...(grouped.get(item.paymentId) ?? []),
        item,
      ]);
    return [...grouped.values()].map((group) => {
      const first = [...group].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      )[0];
      return {
        detectorId: 'PAYMENT_RECONCILIATION',
        dedupBucket: utcDay(first.createdAt),
        windowStart: first.createdAt,
        windowEnd: asOf,
        targetType: FraudTargetType.PAYMENT,
        targetId: first.paymentId,
        hotelId: first.payment.booking.hotelId,
        bookingId: first.payment.bookingId,
        paymentId: first.paymentId,
        score: FRAUD_RULES.PAYMENT_RECONCILIATION.baseScore,
        reasonCodes: ['PAYMENT_RECONCILIATION_CASE'],
        evidenceRefs: group.map((item) => ({
          eventId: item.id,
          entityType: 'PAYMENT_RECONCILIATION_CASE',
          entityId: item.id,
          occurredAt: item.createdAt.toISOString(),
          source: 'PaymentReconciliationCase',
        })),
        featureSummary: { openCases: group.length },
      };
    });
  }

  private async reviewCopyBurst(asOf: Date): Promise<FraudSignal[]> {
    const rule = FRAUD_RULES.REVIEW_COPY_BURST;
    const rows = await this.prisma.review.findMany({
      where: {
        deletedAt: null,
        hiddenAt: null,
        booking: { status: BookingStatus.COMPLETED },
        createdAt: {
          gte: new Date(asOf.getTime() - rule.windowMs),
          lte: asOf,
        },
      },
      select: {
        id: true,
        userId: true,
        hotelId: true,
        comment: true,
        createdAt: true,
      },
    });
    const grouped = new Map<string, typeof rows>();
    for (const row of rows) {
      const normalized = normalizedReview(row.comment);
      if (normalized.length < 20) continue;
      const hash = createHash('sha256').update(normalized).digest('hex');
      const key = `${row.userId}:${hash}`;
      grouped.set(key, [...(grouped.get(key) ?? []), row]);
    }
    return [...grouped.values()]
      .filter(
        (group) =>
          group.length >= rule.minimum &&
          new Set(group.map((row) => row.hotelId)).size >= rule.distinctHotels,
      )
      .map((group) => ({
        detectorId: 'REVIEW_COPY_BURST',
        dedupBucket: utcDay(
          [...group].sort(
            (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
          )[rule.minimum - 1].createdAt,
        ),
        windowStart: new Date(asOf.getTime() - rule.windowMs),
        windowEnd: asOf,
        targetType: FraudTargetType.USER,
        targetId: group[0].userId,
        // Duplicate reviews across hotels have no single hotel/owner party.
        score: Math.min(
          100,
          rule.baseScore + (group.length - rule.minimum) * rule.extraScore,
        ),
        reasonCodes: ['REVIEW_COPY_BURST'],
        evidenceRefs: group.map((row) => ({
          eventId: row.id,
          entityType: 'REVIEW',
          entityId: row.id,
          occurredAt: row.createdAt.toISOString(),
          source: 'Review.comment',
        })),
        featureSummary: {
          matchingReviews: group.length,
          distinctHotels: new Set(group.map((row) => row.hotelId)).size,
          contentHash: createHash('sha256')
            .update(normalizedReview(group[0].comment))
            .digest('hex'),
          windowDays: rule.windowMs / 86_400_000,
        },
      }));
  }

  private async persist(signal: FraudSignal, asOf: Date) {
    if (
      !Number.isFinite(signal.score) ||
      signal.score < 0 ||
      signal.score > 100 ||
      !Array.isArray(signal.evidenceRefs) ||
      signal.evidenceRefs.length === 0
    )
      throw new Error('Fraud signal has invalid score or no source evidence');
    const key = dedupKey(signal);
    const ruleVersion = FRAUD_RULES[signal.detectorId].version;
    const data = {
      targetType: signal.targetType,
      targetId: signal.targetId,
      hotelId: signal.hotelId,
      bookingId: signal.bookingId,
      paymentId: signal.paymentId,
      detectorId: signal.detectorId,
      ruleVersion,
      dedupKey: key,
      windowStart: signal.windowStart,
      windowEnd: signal.windowEnd,
      score: signal.score,
      severity: riskSeverity(signal.score),
      severityRank:
        riskSeverity(signal.score) === 'HIGH'
          ? 3
          : riskSeverity(signal.score) === 'MEDIUM'
            ? 2
            : 1,
      reasonCodes: signal.reasonCodes,
      evidenceRefs: signal.evidenceRefs,
      featureSummary: signal.featureSummary,
      dataAsOf: asOf,
      lastEvaluatedAt: asOf,
    };
    const evidence = Array.isArray(signal.evidenceRefs)
      ? signal.evidenceRefs.flatMap((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item))
            return [];
          const ref = item as Record<string, unknown>;
          if (
            typeof ref.entityType !== 'string' ||
            typeof ref.entityId !== 'string'
          )
            return [];
          const occurredAt = new Date(
            typeof ref.occurredAt === 'string'
              ? ref.occurredAt
              : asOf.toISOString(),
          );
          if (!Number.isFinite(occurredAt.getTime())) return [];
          return [
            {
              reasonCode: signal.reasonCodes[0] ?? signal.detectorId,
              sourceType: ref.entityType,
              sourceId: ref.entityId,
              sourceEventId:
                typeof ref.eventId === 'string' ? ref.eventId : null,
              sourceField: typeof ref.source === 'string' ? ref.source : null,
              occurredAt,
            },
          ];
        })
      : [];
    try {
      const admins =
        (await this.prisma.user?.findMany({
          where: {
            role: UserRole.ADMIN,
            isActive: true,
            adminProfile: { permissions: { has: 'BOOKING_SUPPORT' } },
          },
          select: { id: true },
        })) ?? [];
      await this.prisma.fraudFlag.create({
        data: {
          ...data,
          workflowRank: 2,
          evidence: {
            create: evidence.map((item) => ({ ...item, revision: 1 })),
          },
          notices: {
            create: admins.map((admin) => ({
              recipientId: admin.id,
              eventType: 'FRAUD_ADMIN_ALERT',
              idempotencyKey: `${key}:DETECTED:${admin.id}:1`,
              title: 'Cảnh báo cần kiểm tra',
              body: `Có tín hiệu ${signal.detectorId} cần Admin xác minh.`,
            })),
          },
          events: {
            create: {
              action: 'DETECTED',
              detail: {
                score: signal.score,
                reasonCodes: signal.reasonCodes,
                asOf: asOf.toISOString(),
              },
            },
          },
        },
      });
      return;
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      )
        throw error;
    }
    const existing = await this.prisma.fraudFlag.findUnique({
      where: { dedupKey: key },
    });
    if (
      !existing ||
      !(
        [
          FraudFlagStatus.OPEN,
          FraudFlagStatus.REVIEWED,
          FraudFlagStatus.CLEARED,
        ] as FraudFlagStatus[]
      ).includes(existing.status) ||
      existing.lastEvaluatedAt > asOf
    )
      return;
    const changed =
      existing.status === FraudFlagStatus.CLEARED ||
      existing.score !== signal.score ||
      JSON.stringify(existing.evidenceRefs) !==
        JSON.stringify(signal.evidenceRefs) ||
      JSON.stringify(existing.featureSummary) !==
        JSON.stringify(signal.featureSummary);
    if (!changed) {
      await this.prisma.fraudFlag.updateMany({
        where: {
          id: existing.id,
          revision: existing.revision,
          status: existing.status,
        },
        data: { lastEvaluatedAt: asOf },
      });
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.fraudFlag.updateMany({
        where: {
          id: existing.id,
          revision: existing.revision,
          status: existing.status,
        },
        data: {
          ...data,
          status:
            existing.status === FraudFlagStatus.CLEARED
              ? FraudFlagStatus.OPEN
              : existing.status,
          workflowRank: existing.status === FraudFlagStatus.REVIEWED ? 1 : 2,
          ...(existing.status === FraudFlagStatus.CLEARED
            ? { assigneeId: null, claimedAt: null }
            : {}),
          lastChangedAt: new Date(),
          revision: { increment: 1 },
        },
      });
      if (updated.count !== 1) return;
      await tx.fraudFlagEvent.create({
        data: {
          flagId: existing.id,
          action:
            existing.status === FraudFlagStatus.CLEARED
              ? 'REOPENED'
              : 'REEVALUATED',
          detail: {
            previousScore: existing.score,
            score: signal.score,
            reasonCodes: signal.reasonCodes,
            asOf: asOf.toISOString(),
          },
        },
      });
      if (evidence.length)
        await tx.fraudEvidence.createMany({
          data: evidence.map((item) => ({
            ...item,
            flagId: existing.id,
            revision: existing.revision + 1,
          })),
          skipDuplicates: true,
        });
      if (existing.severity !== riskSeverity(signal.score)) {
        const admins = await tx.user.findMany({
          where: {
            role: UserRole.ADMIN,
            isActive: true,
            adminProfile: { permissions: { has: 'BOOKING_SUPPORT' } },
          },
          select: { id: true },
        });
        await tx.fraudNotice.createMany({
          data: admins.map((admin) => ({
            flagId: existing.id,
            recipientId: admin.id,
            eventType: 'FRAUD_ADMIN_ALERT',
            idempotencyKey: `${key}:SEVERITY:${existing.revision + 1}:${admin.id}:1`,
            title: 'Cảnh báo thay đổi mức ưu tiên',
            body: `Tín hiệu ${signal.detectorId} cần Admin kiểm tra lại.`,
          })),
          skipDuplicates: true,
        });
      }
    });
  }

  private async clearAbsent(
    detectorId: DetectorId,
    asOf: Date,
    activeKeys: string[],
  ) {
    const flags = await this.prisma.fraudFlag.findMany({
      where: {
        detectorId,
        status: { in: [FraudFlagStatus.OPEN, FraudFlagStatus.REVIEWED] },
        dataAsOf: { lte: asOf },
        dedupKey: { notIn: activeKeys },
      },
      select: { id: true, revision: true, status: true },
    });
    for (const flag of flags)
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.fraudFlag.updateMany({
          where: {
            id: flag.id,
            status: flag.status,
            revision: flag.revision,
          },
          data: {
            status: FraudFlagStatus.CLEARED,
            workflowRank: 0,
            lastChangedAt: new Date(),
            lastEvaluatedAt: asOf,
            revision: { increment: 1 },
          },
        });
        if (changed.count !== 1) return;
        await tx.fraudFlagEvent.create({
          data: {
            flagId: flag.id,
            action: 'CLEARED_BY_REEVALUATION',
            detail: {
              asOf: asOf.toISOString(),
              reason: 'SOURCE_SIGNAL_NO_LONGER_MATCHES',
            },
          },
        });
      });
  }
}
