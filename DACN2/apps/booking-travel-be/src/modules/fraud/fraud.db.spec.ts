import {
  FraudFlagStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';

const databaseTest =
  process.env.RUN_FRAUD_DB_TEST === '1' ? describe : describe.skip;

databaseTest('fraud pipeline on PostgreSQL', () => {
  const db = new PrismaClient();

  afterAll(async () => db.$disconnect());

  it('creates evidence, lets Admin mark a false positive, writes audit, and leaves payment/booking intact', async () => {
    const booking = await db.booking.findFirst({
      select: { id: true, totalAmount: true, currency: true, status: true },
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
                  callback: (
                    client: Prisma.TransactionClient,
                  ) => Promise<unknown>,
                ) => callback(tx);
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

          const admin = new AdminFraudService(scoped as never);
          const actor = {
            id: 'test-admin',
            role: UserRole.ADMIN,
            permissions: ['BOOKING_SUPPORT'],
          };
          const detail = await admin.detail(flag.id, actor);
          expect(detail.sourceAvailable).toBe(true);
          await admin.review(
            flag.id,
            {
              status: FraudFlagStatus.FALSE_POSITIVE,
              reason: 'Đã kiểm chứng dữ liệu nguồn trong giao dịch thử.',
              revision: flag.revision,
            },
            actor,
          );
          const events = await tx.fraudFlagEvent.findMany({
            where: { flagId: flag.id },
          });
          expect(events.map((event) => event.action).sort()).toEqual([
            'DETECTED',
            'FALSE_POSITIVE',
            'VIEWED',
          ]);
          const stillBooking = await tx.booking.findUniqueOrThrow({
            where: { id: booking.id },
          });
          const stillPayment = await tx.payment.findUniqueOrThrow({
            where: { id: payment.id },
          });
          expect(stillBooking.status).toBe(booking.status);
          expect(stillPayment.status).toBe(PaymentStatus.SUCCESS);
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
