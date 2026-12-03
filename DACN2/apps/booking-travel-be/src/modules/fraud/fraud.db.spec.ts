import {
  FraudFlagStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';
import { FraudNoticeService } from './fraud-notice.service';

const databaseTest =
  process.env.RUN_FRAUD_DB_TEST === '1' ? describe : describe.skip;

databaseTest('fraud pipeline on PostgreSQL', () => {
  const db = new PrismaClient();

  afterAll(async () => db.$disconnect());

  it('creates evidence, lets Admin mark a false positive, writes audit, and leaves payment/booking intact', async () => {
    const booking = await db.booking.findFirst({
      select: {
        id: true,
        userId: true,
        totalAmount: true,
        currency: true,
        status: true,
      },
    });
    if (!booking)
      throw new Error('Run db:setup before the PostgreSQL fraud test.');
    const before = await db.fraudFlag.count();
    const marker = 'ROLLBACK_FRAUD_TEST';

    await expect(
      db.$transaction(
        async (tx) => {
          const payment = await tx.payment.create({
            data: {
              bookingId: booking.id,
              status: PaymentStatus.SUCCESS,
              amount: booking.totalAmount.add(new Prisma.Decimal(1)),
              currency: booking.currency,
              succeededAt: new Date(),
            },
          });
          const asOf = new Date();
          const scoped = new Proxy(tx, {
            get(target, property) {
              if (property === '$transaction')
                return async (
                  callback:
                    | ((client: Prisma.TransactionClient) => Promise<unknown>)
                    | Promise<unknown>[],
                ) =>
                  Array.isArray(callback)
                    ? Promise.all(callback)
                    : callback(tx);
              return Reflect.get(target, property) as unknown;
            },
          });
          const scanner = new FraudScanService(scoped as never);
          await scanner.scan(asOf);
          const flag = await tx.fraudFlag.findFirstOrThrow({
            where: {
              targetId: payment.id,
              detectorId: 'PAYMENT_AMOUNT_MISMATCH',
            },
          });
          expect(flag.reasonCodes).toEqual(['PAYMENT_AMOUNT_MISMATCH']);
          expect(flag.evidenceRefs).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ entityId: payment.id }),
            ]),
          );

          const notices = new FraudNoticeService(scoped as never);
          const admin = new AdminFraudService(scoped as never, notices);
          const actor = {
            id: 'test-admin',
            role: UserRole.ADMIN,
            permissions: ['BOOKING_SUPPORT'],
          };
          const detail = await admin.detail(flag.id, actor);
          expect(detail.sourceAvailable).toBe(true);
          expect(detail.currentEvidence).toHaveLength(2);
          expect(detail.parties.customer?.id).toBe(booking.userId);
          expect(detail.transaction.payment?.amount.toString()).toBe(
            payment.amount.toString(),
          );
          const paymentEvidence = detail.currentEvidence.find(
            (item) => item.sourceType === 'PAYMENT',
          );
          expect(paymentEvidence).toBeDefined();
          const source = await admin.evidenceSource(
            flag.id,
            paymentEvidence!.id,
          );
          expect(source.state).toBe('AVAILABLE');
          expect(source.record?.id).toBe(payment.id);
          await expect(
            admin.evidenceSource('another-case', paymentEvidence!.id),
          ).rejects.toThrow();
          expect(detail.viewedByMe).toBe(false);
          await admin.markViewed(flag.id, actor);
          expect((await admin.detail(flag.id, actor)).viewedByMe).toBe(true);
          await expect(
            notices.preview(flag.id, 'other-user', 'Kiểm tra booking hiện có'),
          ).rejects.toThrow();
          const preview = await notices.preview(
            flag.id,
            booking.userId,
            'Xác minh booking đang xử lý',
          );
          expect(preview.body).not.toContain('gian lận');
          await admin.requestVerification(
            flag.id,
            {
              recipientId: booking.userId,
              purpose: 'Xác minh booking đang xử lý',
              revision: flag.revision,
            },
            actor,
          );
          const otherUser = await tx.user.findFirst({
            where: { id: { not: booking.userId }, isActive: true },
            select: { id: true },
          });
          if (otherUser) {
            const wrongRecipient = await tx.fraudNotice.create({
              data: {
                flagId: flag.id,
                recipientId: otherUser.id,
                eventType: 'FRAUD_VERIFY_REQUEST',
                idempotencyKey: `fraud-test-wrong-${payment.id}`,
                title: 'Cần xác minh',
                body: 'Nội dung kiểm thử',
                createdAt: new Date('2020-01-01T00:00:00.000Z'),
                nextAttemptAt: new Date('2020-01-01T00:00:00.000Z'),
              },
            });
            await notices.deliverPending();
            expect(
              (
                await tx.fraudNotice.findUniqueOrThrow({
                  where: { id: wrongRecipient.id },
                })
              ).status,
            ).toBe('CANCELLED');
            expect(
              await tx.userNotification.count({
                where: { fraudNoticeId: wrongRecipient.id },
              }),
            ).toBe(0);
          }
          await expect(
            admin.requestVerification(
              flag.id,
              {
                recipientId: booking.userId,
                purpose: 'Xác minh booking đang xử lý',
                revision: flag.revision,
              },
              actor,
            ),
          ).rejects.toThrow();
          await notices.deliverPending();
          await notices.deliverPending();
          const publicNotices = await tx.userNotification.findMany({
            where: { userId: booking.userId, type: 'FRAUD_VERIFY_REQUEST' },
          });
          expect(publicNotices).toHaveLength(1);
          expect(JSON.stringify(publicNotices[0].data)).not.toMatch(
            /score|reasonCodes|paymentId|caseId/,
          );
          await admin.review(
            flag.id,
            {
              status: FraudFlagStatus.FALSE_POSITIVE,
              reason: 'Đã kiểm chứng dữ liệu nguồn trong giao dịch thử.',
              revision: flag.revision + 1,
            },
            actor,
          );
          await notices.deliverPending();
          const resolved = await tx.userNotification.findMany({
            where: { userId: booking.userId, type: 'FRAUD_VERIFY_RESOLVED' },
          });
          expect(resolved).toHaveLength(1);
          const events = await tx.fraudFlagEvent.findMany({
            where: { flagId: flag.id },
          });
          expect(events.map((event) => event.action).sort()).toEqual([
            'DETECTED',
            'FALSE_POSITIVE',
            'VERIFY_REQUESTED',
          ]);
          const stillBooking = await tx.booking.findUniqueOrThrow({
            where: { id: booking.id },
          });
          const stillPayment = await tx.payment.findUniqueOrThrow({
            where: { id: payment.id },
          });
          expect(stillBooking.status).toBe(booking.status);
          expect(stillPayment.status).toBe(PaymentStatus.SUCCESS);
          const prefix = `fraud-fixture-${payment.id}-`;
          await tx.fraudFlag.createMany({
            data: Array.from({ length: 6 }, (_, index) => ({
              dedupKey: `${prefix}${index}`,
              detectorId: 'BOOKING_EXIT_BURST',
              ruleVersion: '1',
              targetType: 'USER',
              targetId: `${prefix}${index}`,
              score: index % 3 === 0 ? 80 : index % 3 === 1 ? 60 : 30,
              severity:
                index % 3 === 0 ? 'HIGH' : index % 3 === 1 ? 'MEDIUM' : 'LOW',
              severityRank: index % 3 === 0 ? 3 : index % 3 === 1 ? 2 : 1,
              workflowRank: 2,
              windowStart: asOf,
              windowEnd: asOf,
              reasonCodes: ['BOOKING_EXIT_BURST'],
              evidenceRefs: [],
              featureSummary: { exitedBookings: 4, windowHours: 24 },
              generatedAt: asOf,
              dataAsOf: asOf,
              lastEvaluatedAt: asOf,
              lastChangedAt: asOf,
            })),
          });
          const first = await admin.list(
            { page: 1, limit: 2, search: prefix, sort: 'priority' },
            actor,
          );
          expect(first.total).toBe(6);
          expect(first.items).toHaveLength(2);
          expect(first.items.every((item) => item.severityRank === 3)).toBe(
            true,
          );
          const second = await admin.list(
            {
              page: 2,
              limit: 2,
              search: prefix,
              sort: 'priority',
              cursor: first.nextCursor!,
            },
            actor,
          );
          expect(second.items).toHaveLength(2);
          expect(
            new Set([...first.items, ...second.items].map((item) => item.id))
              .size,
          ).toBe(4);
          const third = await admin.list(
            {
              page: 3,
              limit: 2,
              search: prefix,
              sort: 'priority',
              cursor: second.nextCursor!,
            },
            actor,
          );
          expect(third.items).toHaveLength(2);
          expect(third.nextCursor).toBeNull();
          expect(
            new Set(
              [...first.items, ...second.items, ...third.items].map(
                (item) => item.id,
              ),
            ).size,
          ).toBe(6);
          await expect(
            admin.list(
              {
                page: 2,
                limit: 2,
                search: 'changed',
                sort: 'priority',
                cursor: first.nextCursor!,
              },
              actor,
            ),
          ).rejects.toThrow('Con trỏ');
          const ascending = await admin.list(
            { page: 1, limit: 2, search: prefix, sort: 'severity_asc' },
            actor,
          );
          expect(ascending.items.every((item) => item.severityRank === 1)).toBe(
            true,
          );
          const descending = await admin.list(
            { page: 1, limit: 2, search: prefix, sort: 'severity_desc' },
            actor,
          );
          expect(
            descending.items.every((item) => item.severityRank === 3),
          ).toBe(true);
          await tx.payment.delete({ where: { id: payment.id } });
          const missingSource = await admin.detail(flag.id, actor);
          expect(missingSource.sourceAvailable).toBe(false);
          expect(
            missingSource.missingEvidence.map(
              (ref) => `${ref.entityType}:${ref.entityId}`,
            ),
          ).toContain(`PAYMENT:${payment.id}`);
          throw new Error(marker);
        },
        { timeout: 30_000 },
      ),
    ).rejects.toThrow(marker);

    expect(await db.fraudFlag.count()).toBe(before);
  }, 40_000);
});
