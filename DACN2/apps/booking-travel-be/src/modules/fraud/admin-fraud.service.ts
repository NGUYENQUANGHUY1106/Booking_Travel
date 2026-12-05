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
import { createHash } from 'node:crypto';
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
  cursor?: string;
  sort?:
    | 'priority'
    | 'severity_asc'
    | 'severity_desc'
    | 'newest'
    | 'oldest'
    | 'waiting';
  hotelId?: string;
  assigneeId?: string;
  unread?: boolean;
  hasNotice?: boolean;
};

function fraudSummary(detectorId: string, value: Prisma.JsonValue): string {
  const feature =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Prisma.JsonValue>)
      : {};
  const count = (key: string) =>
    typeof feature[key] === 'number' ? feature[key] : null;
  const scalar = (key: string, fallback: string) =>
    typeof feature[key] === 'string' || typeof feature[key] === 'number'
      ? String(feature[key])
      : fallback;
  switch (detectorId) {
    case 'BOOKING_EXIT_BURST':
      return `${count('exitedBookings') ?? 'Nhiều'} booking bị hủy hoặc hết hạn trong ${count('windowHours') ?? 24} giờ; cần đối chiếu lý do từng booking.`;
    case 'PAYMENT_AMOUNT_MISMATCH':
      return `Thanh toán ghi ${scalar('paidAmount', 'chưa rõ')} ${scalar('currency', '')}, booking ghi ${scalar('expectedAmount', 'chưa rõ')} ${scalar('bookingCurrency', '')}.`;
    case 'PAYMENT_RECONCILIATION':
      return `${count('openCases') ?? 'Có'} hồ sơ đối soát thanh toán còn mở; chưa kết luận có sai lệch.`;
    case 'REVIEW_COPY_BURST':
      return `${count('matchingReviews') ?? 'Nhiều'} đánh giá có nội dung trùng tại ${count('distinctHotels') ?? 'nhiều'} khách sạn trong ${count('windowDays') ?? 7} ngày.`;
    default:
      return 'Có tín hiệu cần Admin đối chiếu với bản ghi nguồn.';
  }
}

@Injectable()
export class AdminFraudService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notices: FraudNoticeService,
  ) {}

  async summary(actor: AuthenticatedUser) {
    const active = { in: [FraudFlagStatus.OPEN, FraudFlagStatus.REVIEWED] };
    const [unread, needsInvestigation, inReview, concluded, latest] =
      await this.prisma.$transaction([
        this.prisma.fraudFlag.count({
          where: { status: active, views: { none: { adminId: actor.id } } },
        }),
        this.prisma.fraudFlag.count({
          where: { status: FraudFlagStatus.OPEN },
        }),
        this.prisma.fraudFlag.count({
          where: { status: FraudFlagStatus.REVIEWED },
        }),
        this.prisma.fraudFlag.count({
          where: {
            status: {
              in: [
                FraudFlagStatus.CONFIRMED,
                FraudFlagStatus.FALSE_POSITIVE,
                FraudFlagStatus.INSUFFICIENT_EVIDENCE,
                FraudFlagStatus.ACTIONED,
                FraudFlagStatus.CLOSED,
              ],
            },
          },
        }),
        this.prisma.fraudFlagEvent.findFirst({
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, createdAt: true },
        }),
      ]);
    return {
      unread,
      needsInvestigation,
      inReview,
      concluded,
      badgeCount: unread,
      lastUpdatedAt: latest?.createdAt ?? null,
      eventCursor: latest?.id ?? null,
    };
  }

  async list(query: FraudListQuery, actor?: AuthenticatedUser) {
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
    const sort = query.sort ?? 'priority';
    const where: Prisma.FraudFlagWhereInput = {
      status: query.status,
      severity: query.severity,
      targetType: query.targetType,
      detectorId: query.detectorId,
      hotelId: query.hotelId,
      assigneeId: query.assigneeId,
      ...(query.unread !== undefined && actor
        ? {
            views: query.unread
              ? { none: { adminId: actor.id } }
              : { some: { adminId: actor.id } },
          }
        : {}),
      ...(query.hasNotice !== undefined
        ? {
            notices: query.hasNotice ? { some: {} } : { none: {} },
          }
        : {}),
      generatedAt: from || to ? { gte: from, lte: to } : undefined,
      ...(search
        ? {
            OR: [
              { id: { contains: search, mode: 'insensitive' as const } },
              { targetId: { contains: search, mode: 'insensitive' as const } },
              { bookingId: { contains: search, mode: 'insensitive' as const } },
              { paymentId: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const filterKey = createHash('sha256')
      .update(
        JSON.stringify({
          status: query.status,
          severity: query.severity,
          targetType: query.targetType,
          detectorId: query.detectorId,
          search,
          from: query.from,
          to: query.to,
          hotelId: query.hotelId,
          assigneeId: query.assigneeId,
          unread: query.unread,
          hasNotice: query.hasNotice,
          sort,
        }),
      )
      .digest('hex')
      .slice(0, 16);
    // Rank timestamps can be set by PostgreSQL defaults; use the same clock
    // for the watermark so a just committed case is not hidden by host skew.
    let snapshot = (
      await this.prisma.$queryRaw<{ currentAt: Date }[]>`
        SELECT clock_timestamp() AS "currentAt"
      `
    )[0].currentAt;
    let cursorValues:
      | {
          id: string;
          severityRank: number;
          workflowRank: number;
          lastChangedAt: Date;
          generatedAt: Date;
        }
      | undefined;
    if (query.cursor) {
      try {
        const parsed = JSON.parse(
          Buffer.from(query.cursor, 'base64url').toString(),
        ) as {
          id: string;
          snapshot: string;
          filterKey: string;
          severityRank: number;
          workflowRank: number;
          lastChangedAt: string;
          generatedAt: string;
        };
        if (parsed.filterKey !== filterKey || typeof parsed.id !== 'string')
          throw new Error('cursor');
        snapshot = new Date(parsed.snapshot);
        if (!Number.isFinite(snapshot.getTime())) throw new Error('cursor');
        cursorValues = {
          id: parsed.id,
          severityRank: parsed.severityRank,
          workflowRank: parsed.workflowRank,
          lastChangedAt: new Date(parsed.lastChangedAt),
          generatedAt: new Date(parsed.generatedAt),
        };
        if (
          !Number.isInteger(cursorValues.severityRank) ||
          !Number.isInteger(cursorValues.workflowRank) ||
          !Number.isFinite(cursorValues.lastChangedAt.getTime()) ||
          !Number.isFinite(cursorValues.generatedAt.getTime())
        )
          throw new Error('cursor');
      } catch {
        throw new BadRequestException(
          'Con trỏ phân trang không hợp lệ hoặc bộ lọc đã thay đổi.',
        );
      }
    }
    where.lastChangedAt = { lte: snapshot };
    const orderBy: Prisma.FraudFlagOrderByWithRelationInput[] =
      sort === 'severity_asc'
        ? [{ severityRank: 'asc' }, { lastChangedAt: 'desc' }, { id: 'desc' }]
        : sort === 'severity_desc'
          ? [
              { severityRank: 'desc' },
              { lastChangedAt: 'desc' },
              { id: 'desc' },
            ]
          : sort === 'newest'
            ? [{ generatedAt: 'desc' }, { id: 'desc' }]
            : sort === 'oldest' || sort === 'waiting'
              ? [{ generatedAt: 'asc' }, { id: 'asc' }]
              : [
                  { severityRank: 'desc' },
                  { workflowRank: 'desc' },
                  { lastChangedAt: 'desc' },
                  { id: 'desc' },
                ];
    const after: Prisma.FraudFlagWhereInput | undefined = cursorValues
      ? sort === 'newest' || sort === 'oldest' || sort === 'waiting'
        ? {
            OR: [
              {
                generatedAt: {
                  [sort === 'newest' ? 'lt' : 'gt']: cursorValues.generatedAt,
                },
              },
              {
                generatedAt: cursorValues.generatedAt,
                id: { [sort === 'newest' ? 'lt' : 'gt']: cursorValues.id },
              },
            ],
          }
        : sort === 'severity_asc' || sort === 'severity_desc'
          ? {
              OR: [
                {
                  severityRank: {
                    [sort === 'severity_asc' ? 'gt' : 'lt']:
                      cursorValues.severityRank,
                  },
                },
                {
                  severityRank: cursorValues.severityRank,
                  lastChangedAt: { lt: cursorValues.lastChangedAt },
                },
                {
                  severityRank: cursorValues.severityRank,
                  lastChangedAt: cursorValues.lastChangedAt,
                  id: { lt: cursorValues.id },
                },
              ],
            }
          : {
              OR: [
                { severityRank: { lt: cursorValues.severityRank } },
                {
                  severityRank: cursorValues.severityRank,
                  workflowRank: { lt: cursorValues.workflowRank },
                },
                {
                  severityRank: cursorValues.severityRank,
                  workflowRank: cursorValues.workflowRank,
                  lastChangedAt: { lt: cursorValues.lastChangedAt },
                },
                {
                  severityRank: cursorValues.severityRank,
                  workflowRank: cursorValues.workflowRank,
                  lastChangedAt: cursorValues.lastChangedAt,
                  id: { lt: cursorValues.id },
                },
              ],
            }
      : undefined;
    const [total, open, pageItems] = await this.prisma.$transaction([
      this.prisma.fraudFlag.count({ where }),
      this.prisma.fraudFlag.count({
        where: {
          status: { in: [FraudFlagStatus.OPEN, FraudFlagStatus.REVIEWED] },
        },
      }),
      this.prisma.fraudFlag.findMany({
        where: after ? { AND: [where, after] } : where,
        orderBy,
        take: limit + 1,
        ...(!cursorValues ? { skip: (page - 1) * limit } : {}),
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
          severityRank: true,
          workflowRank: true,
          reasonCodes: true,
          status: true,
          generatedAt: true,
          dataAsOf: true,
          lastChangedAt: true,
          revision: true,
          assigneeId: true,
          featureSummary: true,
          windowStart: true,
          windowEnd: true,
          _count: { select: { evidence: true } },
          views: {
            where: { adminId: actor?.id ?? '' },
            select: { viewedAt: true },
            take: 1,
          },
        },
      }),
    ]);
    const hasNext = pageItems.length > limit;
    const rows = pageItems.slice(0, limit);
    if (!rows.length)
      return {
        items: [],
        total,
        open,
        page,
        limit,
        nextCursor: null,
        snapshotAt: snapshot,
      };
    const bookingIds = [
      ...new Set(
        rows
          .map((row) => row.bookingId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const hotelsIds = [
      ...new Set(
        rows
          .map((row) => row.hotelId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const [bookings, hotels, targets, assignees] = await Promise.all([
      this.prisma.booking.findMany({
        where: { id: { in: bookingIds } },
        select: { id: true, code: true, userId: true, hotelId: true },
      }),
      this.prisma.hotel.findMany({
        where: { id: { in: hotelsIds } },
        select: { id: true, name: true, ownerId: true },
      }),
      this.prisma.user.findMany({
        where: {
          id: {
            in: rows
              .filter((row) => row.targetType === 'USER')
              .map((row) => row.targetId),
          },
        },
        select: { id: true, fullName: true },
      }),
      this.prisma.user.findMany({
        where: {
          id: {
            in: rows
              .map((row) => row.assigneeId)
              .filter((id): id is string => Boolean(id)),
          },
        },
        select: { id: true, fullName: true },
      }),
    ]);
    const bookingById = new Map(bookings.map((item) => [item.id, item]));
    const hotelById = new Map(hotels.map((item) => [item.id, item]));
    const userIds = [
      ...new Set([
        ...bookings.map((item) => item.userId),
        ...hotels.map((item) => item.ownerId),
      ]),
    ];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true },
    });
    const userById = new Map(
      [...users, ...targets].map((item) => [item.id, item]),
    );
    const assigneeById = new Map(assignees.map((item) => [item.id, item]));
    const items = rows.map(({ views, _count, ...row }) => {
      const booking = row.bookingId
        ? bookingById.get(row.bookingId)
        : undefined;
      const hotel = booking
        ? hotelById.get(booking.hotelId)
        : row.hotelId
          ? hotelById.get(row.hotelId)
          : undefined;
      const customer = booking
        ? userById.get(booking.userId)
        : row.targetType === 'USER'
          ? userById.get(row.targetId)
          : undefined;
      return {
        ...row,
        bookingCode: booking?.code ?? null,
        customer: customer
          ? { id: customer.id, name: customer.fullName }
          : null,
        hotel: hotel ? { id: hotel.id, name: hotel.name } : null,
        owner:
          hotel && booking
            ? {
                id: hotel.ownerId,
                name: userById.get(hotel.ownerId)?.fullName ?? 'Chưa xác định',
              }
            : null,
        assignedAdmin: row.assigneeId
          ? {
              id: row.assigneeId,
              name:
                assigneeById.get(row.assigneeId)?.fullName ?? 'Chưa xác định',
            }
          : null,
        readByMeAt: views[0]?.viewedAt ?? null,
        humanSummary: fraudSummary(row.detectorId, row.featureSummary),
        evidenceCount: _count.evidence,
      };
    });
    const nextCursor =
      hasNext && rows.length
        ? Buffer.from(
            JSON.stringify({
              id: rows[rows.length - 1].id,
              severityRank: rows[rows.length - 1].severityRank,
              workflowRank: rows[rows.length - 1].workflowRank,
              lastChangedAt: rows[rows.length - 1].lastChangedAt.toISOString(),
              generatedAt: rows[rows.length - 1].generatedAt.toISOString(),
              snapshot: snapshot.toISOString(),
              filterKey,
            }),
          ).toString('base64url')
        : null;
    return {
      items,
      total,
      open,
      page,
      limit,
      nextCursor,
      snapshotAt: snapshot,
    };
  }

  async detail(id: string, actor: AuthenticatedUser) {
    const flag = await this.prisma.fraudFlag.findUnique({
      where: { id },
      include: {
        events: { orderBy: { createdAt: 'desc' }, take: 100 },
        evidence: {
          orderBy: [{ revision: 'desc' }, { occurredAt: 'desc' }],
          take: 200,
        },
      },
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
    const payment = flag.paymentId
      ? await this.prisma.payment.findUnique({
          where: { id: flag.paymentId },
          select: {
            id: true,
            bookingId: true,
            userId: true,
            amount: true,
            currency: true,
            status: true,
            method: true,
            reference: true,
            paidAt: true,
            createdAt: true,
            updatedAt: true,
          },
        })
      : null;
    const booking = flag.bookingId
      ? await this.prisma.booking.findUnique({
          where: { id: flag.bookingId },
          select: {
            id: true,
            code: true,
            userId: true,
            hotelId: true,
            status: true,
            paymentMethod: true,
            totalAmount: true,
            currency: true,
            createdAt: true,
            updatedAt: true,
          },
        })
      : null;
    const hotel = booking
      ? await this.prisma.hotel.findUnique({
          where: { id: booking.hotelId },
          select: { id: true, name: true, ownerId: true, updatedAt: true },
        })
      : null;
    const userIds = [
      ...new Set(
        [
          booking?.userId,
          payment?.userId,
          flag.targetType === FraudTargetType.USER ? flag.targetId : undefined,
          hotel?.ownerId,
        ].filter((userId): userId is string => Boolean(userId)),
      ),
    ];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, status: true, isActive: true },
    });
    const byUser = new Map(users.map((user) => [user.id, user]));
    const refunds = payment
      ? await this.prisma.refundRequest.findMany({
          where: { paymentId: payment.id },
          select: {
            id: true,
            amount: true,
            currency: true,
            status: true,
            completedAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
      : [];
    const latestEvidenceRevision = flag.evidence[0]?.revision;
    return {
      ...flag,
      viewedByMe: Boolean(viewed),
      readByMeAt: viewed?.viewedAt ?? null,
      sourceAvailable: sourceAvailable && missingEvidence.length === 0,
      missingEvidence,
      currentEvidence: flag.evidence.filter(
        (item) => item.revision === latestEvidenceRevision,
      ),
      parties: {
        customer:
          (booking?.userId ??
          (flag.targetType === FraudTargetType.USER
            ? flag.targetId
            : undefined))
            ? (byUser.get(booking?.userId ?? flag.targetId) ?? null)
            : null,
        payer: payment?.userId ? (byUser.get(payment.userId) ?? null) : null,
        hotel,
        owner: hotel ? (byUser.get(hotel.ownerId) ?? null) : null,
        ownershipBasis: hotel
          ? 'Chủ khách sạn hiện tại; chưa có snapshot chủ tại thời điểm phát hiện'
          : 'Không xác định một khách sạn duy nhất cho tín hiệu này',
      },
      transaction: { booking, payment, refunds },
    };
  }

  async evidenceSource(flagId: string, evidenceId: string) {
    const evidence = await this.prisma.fraudEvidence.findFirst({
      where: { id: evidenceId, flagId },
    });
    if (!evidence)
      throw new NotFoundException('Không tìm thấy bằng chứng trong hồ sơ này.');
    const { sourceType, sourceId } = evidence;
    const record =
      sourceType === 'BOOKING'
        ? await this.prisma.booking.findUnique({
            where: { id: sourceId },
            select: {
              id: true,
              code: true,
              userId: true,
              hotelId: true,
              status: true,
              totalAmount: true,
              currency: true,
              paymentMethod: true,
              cancelledAt: true,
              createdAt: true,
              updatedAt: true,
            },
          })
        : sourceType === 'PAYMENT'
          ? await this.prisma.payment.findUnique({
              where: { id: sourceId },
              select: {
                id: true,
                bookingId: true,
                userId: true,
                status: true,
                amount: true,
                currency: true,
                method: true,
                reference: true,
                paidAt: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : sourceType === 'REVIEW'
            ? await this.prisma.review.findUnique({
                where: { id: sourceId },
                select: {
                  id: true,
                  bookingId: true,
                  hotelId: true,
                  userId: true,
                  rating: true,
                  comment: true,
                  deletedAt: true,
                  hiddenAt: true,
                  createdAt: true,
                  updatedAt: true,
                },
              })
            : sourceType === 'PAYMENT_RECONCILIATION_CASE'
              ? await this.prisma.paymentReconciliationCase.findUnique({
                  where: { id: sourceId },
                  select: {
                    id: true,
                    paymentId: true,
                    status: true,
                    reason: true,
                    createdAt: true,
                  },
                })
              : null;
    return {
      evidenceId: evidence.id,
      sourceType,
      sourceId,
      sourceField: evidence.sourceField,
      occurredAt: evidence.occurredAt,
      collectedAt: evidence.collectedAt,
      state: record ? 'AVAILABLE' : 'MISSING',
      record,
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
        data: {
          status: FraudFlagStatus.ACTIONED,
          workflowRank: 0,
          lastChangedAt: new Date(),
          revision: { increment: 1 },
        },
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
            FraudFlagStatus.INSUFFICIENT_EVIDENCE,
          ] as FraudFlagStatus[]
        ).includes(flag.status)
      )
        throw new ConflictException(
          'Chỉ đóng hồ sơ đã có kết luận hoặc biện pháp.',
        );
      const changed = await tx.fraudFlag.updateMany({
        where: { id, revision: input.revision, status: flag.status },
        data: {
          status: FraudFlagStatus.CLOSED,
          workflowRank: 0,
          lastChangedAt: new Date(),
          revision: { increment: 1 },
        },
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
        data: { lastChangedAt: new Date(), revision: { increment: 1 } },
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
          FraudFlagStatus.INSUFFICIENT_EVIDENCE,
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
      if (input.status === FraudFlagStatus.CONFIRMED) {
        const evidence = await tx.fraudEvidence.findMany({
          where: { flagId: id },
          orderBy: { revision: 'desc' },
          select: { revision: true, sourceType: true, sourceId: true },
        });
        const current = evidence.filter(
          (item) => item.revision === evidence[0]?.revision,
        );
        if (!current.length)
          throw new ConflictException('Chưa có chứng cứ nguồn để xác nhận.');
        const sources = await Promise.all(
          current.map(async (item) => {
            if (item.sourceType === 'BOOKING')
              return tx.booking.findUnique({
                where: { id: item.sourceId },
                select: { id: true },
              });
            if (item.sourceType === 'PAYMENT')
              return tx.payment.findUnique({
                where: { id: item.sourceId },
                select: { id: true },
              });
            if (item.sourceType === 'REVIEW')
              return tx.review.findUnique({
                where: { id: item.sourceId },
                select: { id: true },
              });
            if (item.sourceType === 'PAYMENT_RECONCILIATION_CASE')
              return tx.paymentReconciliationCase.findUnique({
                where: { id: item.sourceId },
                select: { id: true },
              });
            return null;
          }),
        );
        if (sources.some((source) => !source))
          throw new ConflictException(
            'Một bản ghi nguồn đã mất; cần điều tra lại trước khi xác nhận.',
          );
        if (flag.detectorId === 'PAYMENT_AMOUNT_MISMATCH' && flag.paymentId) {
          const payment = await tx.payment.findUnique({
            where: { id: flag.paymentId },
            select: {
              amount: true,
              currency: true,
              status: true,
              booking: { select: { totalAmount: true, currency: true } },
            },
          });
          if (
            !payment ||
            !(['PAID', 'SUCCESS'] as string[]).includes(payment.status) ||
            (payment.amount.equals(payment.booking.totalAmount) &&
              payment.currency === payment.booking.currency)
          )
            throw new ConflictException(
              'Chênh lệch thanh toán không còn ở nguồn; cần đánh giá lại case.',
            );
        }
      }
      const updated = await tx.fraudFlag.updateMany({
        where: { id, status: flag.status, revision: input.revision },
        data: {
          status: input.status,
          workflowRank: input.status === FraudFlagStatus.REVIEWED ? 1 : 0,
          lastChangedAt: new Date(),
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
      const reviewAudit = await tx.fraudFlagEvent.create({
        data: {
          flagId: id,
          action: input.status,
          actorId: actor.id,
          detail: { reason, previousStatus: flag.status },
        },
      });
      await tx.adminAuditEvent.create({
        data: {
          actorId: actor.id,
          actorRole: 'ADMIN',
          action: input.status,
          entityType: 'FRAUD_FLAG',
          entityId: id,
          relatedIds: { bookingId: flag.bookingId, paymentId: flag.paymentId },
          before: { status: flag.status, revision: flag.revision },
          after: { status: input.status, revision: flag.revision + 1 },
          reason,
          requestId: reviewAudit.id,
          sourceEventId: reviewAudit.id,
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
