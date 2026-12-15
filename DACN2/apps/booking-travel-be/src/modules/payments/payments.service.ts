import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  BookingPaymentMethod,
  BookingStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { SimulatorSignature, type SimulatorEvent } from './simulator-signature';
import { PlatformVouchersService } from '../promotions/platform-vouchers.service';
import { BookingInvoicesService } from '../bookings/booking-invoices.service';
import {
  sePayAvailable,
  sePayConfiguration,
  sePayInstructions,
  sePayReference,
  type SePayEvent,
  type SePayProvider,
} from './sepay';

const PAY_AT_HOTEL_INSTRUCTIONS =
  'Thanh toán trực tiếp tại quầy khách sạn khi nhận phòng.';
// Leave time for connection acquisition and the HTTP response within SePay's 30s limit.
const SEPAY_WEBHOOK_TRANSACTION_TIMEOUT_MS = 15_000;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly signature: SimulatorSignature,
    private readonly vouchers: PlatformVouchersService = new PlatformVouchersService(
      prisma,
    ),
    private readonly invoices: BookingInvoicesService = new BookingInvoicesService(
      prisma,
    ),
  ) {}

  methods(userId?: string, hotelId?: string) {
    const sepay = sePayConfiguration();
    return {
      payAtHotel: true,
      simulator: this.signature.enabled(),
      ...(sepay && sePayAvailable(userId, hotelId, sepay)
        ? { sepay: sepay.environment }
        : {}),
    };
  }

  async init(bookingId: string, user: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${bookingId} FOR UPDATE`;
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, userId: user.id },
      });
      if (!booking) throw new NotFoundException('Không tìm thấy đặt phòng.');
      const [{ now }] = await tx.$queryRaw<
        { now: Date }[]
      >`SELECT statement_timestamp() AS now`;
      if (booking.status !== BookingStatus.PENDING_PAYMENT)
        throw new ConflictException({
          code: 'BOOKING_NOT_PAYABLE',
          message: 'Đặt phòng không còn chờ thanh toán.',
        });
      if (booking.paymentMethod === BookingPaymentMethod.PAY_AT_HOTEL)
        throw new ConflictException({
          code: 'PAYMENT_METHOD_MISMATCH',
          message: 'Đặt phòng này thanh toán tại khách sạn.',
        });
      if (!booking.paymentDeadline || booking.paymentDeadline <= now) {
        throw new ConflictException({
          code: 'PAYMENT_DEADLINE_EXPIRED',
          message: 'Thời hạn giữ phòng đã hết.',
        });
      }
      const sepay =
        booking.paymentMethod === BookingPaymentMethod.SEPAY
          ? sePayConfiguration()
          : null;
      if (
        booking.paymentMethod === BookingPaymentMethod.SEPAY
          ? !sePayAvailable(user.id, booking.hotelId, sepay)
          : !this.signature.enabled()
      ) {
        throw new ServiceUnavailableException({
          code: 'PAYMENT_PROVIDER_UNAVAILABLE',
          message: 'Cổng thanh toán chưa khả dụng cho đặt phòng này.',
        });
      }
      const provider = sepay?.provider ?? this.signature.provider;
      const previous = await tx.payment.findFirst({
        where: {
          bookingId,
          ...(sepay
            ? { provider: { in: ['SEPAY', 'SEPAY_TEST'] } }
            : { provider }),
        },
        orderBy: { createdAt: 'desc' },
      });
      if (
        sepay &&
        previous &&
        (previous.provider !== provider ||
          previous.merchantId !== sepay.merchantId ||
          previous.reconciliationRequired)
      )
        throw new ConflictException('Giao dịch SePay đang cần đối soát.');
      if (previous?.status === PaymentStatus.PENDING)
        return this.toInitResult(previous, booking.paymentDeadline, provider);
      if (
        previous &&
        (
          [
            PaymentStatus.SUCCESS,
            PaymentStatus.PARTIALLY_REFUNDED,
            PaymentStatus.REFUNDED,
          ] as PaymentStatus[]
        ).includes(previous.status)
      )
        throw new ConflictException({
          code: 'PAYMENT_ALREADY_SUCCESS',
          message: 'Đặt phòng đã được thanh toán.',
        });
      if (
        sepay &&
        (booking.currency !== 'VND' ||
          !booking.totalAmount.isInteger() ||
          booking.totalAmount.lte(0))
      )
        throw new ConflictException(
          'SePay yêu cầu số tiền VND nguyên và dương.',
        );
      const payment = await tx.payment.create({
        data: {
          bookingId,
          ...(sepay ? { userId: user.id } : {}),
          provider,
          merchantId: sepay?.merchantId ?? this.signature.merchantId,
          merchantReference: sepay
            ? sePayReference(sepay.prefix)
            : `BT-PAY-${randomUUID()}`,
          amount: booking.totalAmount,
          currency: booking.currency,
        },
      });
      return this.toInitResult(payment, booking.paymentDeadline, provider);
    });
  }

  async latestForBooking(bookingId: string, user: AuthenticatedUser) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId: user.id },
      select: { id: true },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đặt phòng.');
    const payment = await this.prisma.payment.findFirst({
      where: { bookingId },
      orderBy: { createdAt: 'desc' },
    });
    if (!payment) throw new NotFoundException('Chưa có giao dịch thanh toán.');
    return this.status(payment.id, user);
  }

  async status(paymentId: string, user: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const owned = await tx.payment.findFirst({
        where: { id: paymentId, booking: { userId: user.id } },
        select: { bookingId: true },
      });
      if (!owned)
        throw new NotFoundException('Không tìm thấy giao dịch thanh toán.');
      await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${owned.bookingId} FOR UPDATE`;
      const [{ now }] = await tx.$queryRaw<
        { now: Date }[]
      >`SELECT statement_timestamp() AS now`;
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, booking: { userId: user.id } },
        include: {
          booking: {
            select: {
              id: true,
              code: true,
              status: true,
              paymentDeadline: true,
              totalAmount: true,
              currency: true,
              hotelId: true,
              hotel: {
                select: { name: true, coverImageUrl: true, checkInTime: true },
              },
              roomNameSnapshot: true,
              nights: true,
              adults: true,
              children: true,
              checkIn: true,
              checkOut: true,
            },
          },
        },
      });
      if (!payment)
        throw new NotFoundException('Không tìm thấy giao dịch thanh toán.');
      const booking = payment.booking;
      if (
        booking.status === BookingStatus.PENDING_PAYMENT &&
        booking.paymentDeadline &&
        booking.paymentDeadline <= now
      ) {
        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: BookingStatus.PENDING_PAYMENT,
            paymentDeadline: { lte: now },
            payments: { none: { status: PaymentStatus.SUCCESS } },
          },
          data: { status: BookingStatus.EXPIRED },
        });
        if (updated.count) {
          booking.status = BookingStatus.EXPIRED;
          await this.vouchers.settle(tx, booking.id, 'RELEASED');
        }
      }
      const sepay = sePayConfiguration();
      const transfer =
        sepay &&
        payment.provider === sepay.provider &&
        payment.merchantId === sepay.merchantId &&
        payment.merchantReference &&
        payment.status === PaymentStatus.PENDING &&
        booking.status === BookingStatus.PENDING_PAYMENT &&
        !payment.reconciliationRequired
          ? sePayInstructions(
              sepay,
              payment.merchantReference,
              payment.amount.toFixed(0),
            )
          : undefined;
      return {
        id: payment.id,
        bookingId: booking.id,
        bookingCode: booking.code,
        bookingStatus: booking.status,
        paymentStatus: payment.status,
        provider: payment.provider,
        merchantReference: payment.merchantReference,
        amount: payment.amount.toString(),
        currency: payment.currency,
        paymentDeadline: booking.paymentDeadline,
        holdExpiresAt: booking.paymentDeadline,
        serverNow: now.toISOString(),
        canRetry:
          payment.status === PaymentStatus.FAILED &&
          booking.status === BookingStatus.PENDING_PAYMENT &&
          Boolean(booking.paymentDeadline && booking.paymentDeadline > now),
        canRetryPayment:
          payment.status === PaymentStatus.FAILED &&
          booking.status === BookingStatus.PENDING_PAYMENT &&
          Boolean(booking.paymentDeadline && booking.paymentDeadline > now),
        updatedAt: payment.updatedAt,
        reconciliationRequired: payment.reconciliationRequired,
        failureReason: payment.failureReason,
        ...(transfer ? { transfer } : {}),
        hotelId: booking.hotelId,
        hotelName: booking.hotel.name,
        hotelCoverImageUrl: booking.hotel.coverImageUrl,
        hotelCheckInTime: booking.hotel.checkInTime,
        roomName: booking.roomNameSnapshot,
        nights: booking.nights,
        adults: booking.adults,
        children: booking.children,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
      };
    });
  }

  async webhook(event: SimulatorEvent, payloadHash: string) {
    const result = await this.processWebhook(
      this.signature.provider,
      event,
      payloadHash,
    );
    if (!result.accepted) {
      this.logger.warn(`Webhook rejected: ${result.outcome}`);
      throw new ConflictException({
        code: `PAYMENT_${result.outcome}`,
        message: 'Thông báo thanh toán không khớp giao dịch.',
      });
    }
    return { acknowledged: true, outcome: result.outcome };
  }

  async sePayWebhook(
    provider: SePayProvider,
    event: SePayEvent,
    payloadHash: string,
  ) {
    const result = await this.processWebhook(
      provider,
      event,
      payloadHash,
      event.timestampPrecisionMs,
    );
    if (result.outcome === 'EVENT_ID_REUSED')
      this.logger.warn('SePay webhook changed for a recorded transaction.');
    return result;
  }

  private async processWebhook(
    provider: string,
    event: SimulatorEvent & { occurredAt?: Date },
    payloadHash: string,
    timestampPrecisionMs = 1_000,
  ) {
    const sepay = provider === 'SEPAY' || provider === 'SEPAY_TEST';
    const metadata = sepay
      ? {
          receivedAmount: event.amount,
          paymentCode: event.merchantReference || null,
          occurredAt: event.occurredAt,
        }
      : {};
    const process = async (tx: Prisma.TransactionClient) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`${provider}:${event.eventId}`}))`;
      const initial = await tx.payment.findUnique({
        where: { merchantReference: event.merchantReference },
        select: {
          id: true,
          bookingId: true,
          booking: { select: { hotelId: true, roomId: true } },
        },
      });
      if (initial) {
        // Booking creation uses hotel then room locks. Take them in the same order before confirming inventory.
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${initial.booking.hotelId}))`;
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${initial.booking.roomId}))`;
        await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${initial.bookingId} FOR UPDATE`;
      }
      const prior = await tx.paymentWebhookReceipt.findUnique({
        where: { provider_eventId: { provider, eventId: event.eventId } },
      });
      if (prior) {
        const sameAccepted =
          prior.payloadHash === payloadHash &&
          !['MISMATCH', 'UNKNOWN_REFERENCE'].includes(prior.outcome);
        return {
          outcome:
            prior.payloadHash === payloadHash ? 'DUPLICATE' : 'EVENT_ID_REUSED',
          accepted: sameAccepted,
        };
      }
      const payment = initial
        ? await tx.payment.findUnique({
            where: { id: initial.id },
            include: { booking: true },
          })
        : null;
      if (!payment) {
        await tx.paymentWebhookReceipt.create({
          data: {
            provider,
            eventId: event.eventId,
            payloadHash,
            ...metadata,
            outcome: 'UNKNOWN_REFERENCE',
          },
        });
        return { outcome: 'UNKNOWN_REFERENCE', accepted: false };
      }
      const amount = new Prisma.Decimal(event.amount);
      const earliestTransferTimestamp =
        Math.floor(payment.createdAt.getTime() / timestampPrecisionMs) *
        timestampPrecisionMs;
      const existingTransaction = await tx.payment.findFirst({
        where: { providerTxnId: event.providerTxnId },
        select: { id: true },
      });
      if (
        sepay &&
        payment.merchantId === event.merchantId &&
        payment.currency === event.currency &&
        payment.amount.equals(payment.booking.totalAmount) &&
        payment.booking.currency === event.currency &&
        (payment.reconciliationRequired ||
          !payment.amount.equals(amount) ||
          payment.providerTxnId ||
          !event.occurredAt ||
          event.occurredAt.getTime() < earliestTransferTimestamp)
      ) {
        const reason = payment.providerTxnId
          ? 'ADDITIONAL_TRANSFER'
          : payment.reconciliationRequired
            ? 'MULTIPLE_TRANSFERS'
            : amount.lt(payment.amount)
              ? 'UNDERPAID'
              : amount.gt(payment.amount)
                ? 'OVERPAID'
                : 'TRANSACTION_BEFORE_PAYMENT';
        if (
          payment.status === PaymentStatus.PENDING &&
          !payment.reconciliationRequired
        ) {
          await tx.payment.update({
            where: { id: payment.id },
            data: { reconciliationRequired: true, failureReason: reason },
          });
        }
        await tx.paymentReconciliationCase.upsert({
          where: { paymentId_reason: { paymentId: payment.id, reason } },
          create: { paymentId: payment.id, reason },
          update: {},
        });
        await tx.paymentWebhookReceipt.create({
          data: {
            provider,
            eventId: event.eventId,
            paymentId: payment.id,
            payloadHash,
            outcome: reason,
            ...metadata,
          },
        });
        return { accepted: true, outcome: reason };
      }
      if (
        payment.provider !== provider ||
        payment.merchantId !== event.merchantId ||
        !payment.amount.equals(amount) ||
        payment.currency !== event.currency ||
        (payment.providerTxnId &&
          payment.providerTxnId !== event.providerTxnId) ||
        (existingTransaction && existingTransaction.id !== payment.id) ||
        !payment.booking.totalAmount.equals(amount) ||
        payment.booking.currency !== event.currency
      ) {
        await tx.paymentWebhookReceipt.create({
          data: {
            provider,
            eventId: event.eventId,
            paymentId: payment.id,
            payloadHash,
            ...metadata,
            outcome: 'MISMATCH',
          },
        });
        return { outcome: 'MISMATCH', accepted: false };
      }

      const [{ now }] = await tx.$queryRaw<
        { now: Date }[]
      >`SELECT statement_timestamp() AS now`;
      const booking = payment.booking;
      let outcome: string;
      if (event.status === 'PENDING') {
        outcome = 'PENDING';
      } else if (event.status === 'SUCCESS') {
        if (
          (
            [
              PaymentStatus.SUCCESS,
              PaymentStatus.PARTIALLY_REFUNDED,
              PaymentStatus.REFUNDED,
            ] as PaymentStatus[]
          ).includes(payment.status)
        ) {
          outcome = 'ALREADY_SUCCESS';
        } else {
          const canConfirm =
            booking.status === BookingStatus.PENDING_PAYMENT &&
            Boolean(
              booking.paymentDeadline &&
              booking.paymentDeadline > now &&
              (!event.occurredAt || event.occurredAt < booking.paymentDeadline),
            );
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SUCCESS,
              providerTxnId: event.providerTxnId,
              succeededAt: now,
              ...(sepay ? { paidAt: event.occurredAt } : {}),
              reconciliationRequired: !canConfirm,
              failureReason: null,
            },
          });
          if (canConfirm) {
            await tx.booking.update({
              where: { id: booking.id },
              data: { status: BookingStatus.CONFIRMED },
            });
            await this.vouchers.settle(tx, booking.id, 'CONSUMED');
            await tx.paymentOutboxEvent.upsert({
              where: {
                paymentId_eventType: {
                  paymentId: payment.id,
                  eventType: 'BOOKING_CONFIRMED',
                },
              },
              create: { paymentId: payment.id, eventType: 'BOOKING_CONFIRMED' },
              update: {},
            });
            if (sepay) {
              await this.invoices.issue(booking.id, booking.userId, tx);
              await tx.userNotification.create({
                data: {
                  userId: booking.userId,
                  type: 'BOOKING_CONFIRMED',
                  title: 'Đã xác nhận thanh toán',
                  body: `Đặt phòng ${booking.code} đã được xác nhận.`,
                  data: { bookingId: booking.id, paymentId: payment.id },
                },
              });
            }
            outcome = 'CONFIRMED';
          } else {
            if (
              booking.status === BookingStatus.PENDING_PAYMENT &&
              booking.paymentDeadline &&
              booking.paymentDeadline <= now
            )
              await tx.booking.update({
                where: { id: booking.id },
                data: { status: BookingStatus.EXPIRED },
              });
            if (
              booking.status === BookingStatus.PENDING_PAYMENT &&
              booking.paymentDeadline &&
              booking.paymentDeadline <= now
            )
              await this.vouchers.settle(tx, booking.id, 'RELEASED');
            await tx.paymentReconciliationCase.upsert({
              where: {
                paymentId_reason: {
                  paymentId: payment.id,
                  reason: 'SUCCESS_WITHOUT_ACTIVE_BOOKING',
                },
              },
              create: {
                paymentId: payment.id,
                reason: 'SUCCESS_WITHOUT_ACTIVE_BOOKING',
              },
              update: {},
            });
            outcome = 'RECONCILIATION_REQUIRED';
          }
        }
      } else if (
        (
          [
            PaymentStatus.SUCCESS,
            PaymentStatus.PARTIALLY_REFUNDED,
            PaymentStatus.REFUNDED,
          ] as PaymentStatus[]
        ).includes(payment.status)
      ) {
        outcome = 'STALE_FAILURE';
      } else {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            providerTxnId: event.providerTxnId,
            failureReason: event.failureReason ?? 'PROVIDER_FAILED',
            failedAt: now,
          },
        });
        if (
          booking.status === BookingStatus.PENDING_PAYMENT &&
          booking.paymentDeadline &&
          booking.paymentDeadline <= now
        ) {
          await tx.booking.update({
            where: { id: booking.id },
            data: { status: BookingStatus.EXPIRED },
          });
          await this.vouchers.settle(tx, booking.id, 'RELEASED');
        }
        outcome = 'FAILED';
      }
      await tx.paymentWebhookReceipt.create({
        data: {
          provider,
          eventId: event.eventId,
          paymentId: payment.id,
          payloadHash,
          outcome,
          ...metadata,
        },
      });
      return { outcome, accepted: true };
    };

    return this.prisma.$transaction(
      process,
      sepay ? { timeout: SEPAY_WEBHOOK_TRANSACTION_TIMEOUT_MS } : undefined,
    );
  }

  private toInitResult(
    payment: {
      id: string;
      bookingId: string;
      merchantReference: string | null;
      amount: Prisma.Decimal;
      currency: string;
      status: PaymentStatus;
    },
    deadline: Date,
    provider: string,
  ) {
    return {
      paymentId: payment.id,
      bookingId: payment.bookingId,
      provider,
      merchantReference: payment.merchantReference ?? '',
      amount: payment.amount.toString(),
      currency: payment.currency,
      status: payment.status,
      paymentDeadline: deadline,
      paymentUrl: null,
    };
  }

  async initialize(
    userId: string,
    idempotencyKey: string,
    input: InitializePaymentDto,
  ) {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.bookingId}))`;

        const repeated = await transaction.payment.findUnique({
          where: { idempotencyKey },
          include: { booking: { select: { code: true } } },
        });
        if (repeated) {
          if (
            repeated.userId !== userId ||
            repeated.bookingId !== input.bookingId ||
            repeated.method !== input.method
          ) {
            throw new ConflictException(
              'Idempotency-Key đã được dùng cho yêu cầu khác.',
            );
          }
          return this.response(repeated);
        }

        const booking = await transaction.booking.findFirst({
          where: { id: input.bookingId, userId },
          select: {
            id: true,
            code: true,
            userId: true,
            totalAmount: true,
            currency: true,
            status: true,
            paymentMethod: true,
          },
        });
        if (!booking) {
          throw new NotFoundException('Không tìm thấy booking của bạn.');
        }
        if (booking.paymentMethod !== BookingPaymentMethod.PAY_AT_HOTEL) {
          throw new ConflictException(
            'Booking này sử dụng phương thức thanh toán trực tuyến.',
          );
        }
        if (booking.status !== BookingStatus.CONFIRMED) {
          throw new ConflictException(
            'Booking không ở trạng thái cho phép khởi tạo thanh toán.',
          );
        }
        if (input.method !== PaymentMethod.PAY_AT_HOTEL) {
          throw new BadRequestException(
            'Hiện chỉ hỗ trợ thanh toán tại khách sạn.',
          );
        }
        if (booking.totalAmount.lessThanOrEqualTo(0)) {
          throw new ConflictException('Tổng tiền booking không hợp lệ.');
        }

        const existing = await transaction.payment.findUnique({
          where: {
            bookingId_method: {
              bookingId: booking.id,
              method: input.method,
            },
          },
          include: { booking: { select: { code: true } } },
        });
        if (existing) return this.response(existing);

        const payment = await transaction.payment.create({
          data: {
            reference: `PAY-${randomUUID().slice(0, 8).toUpperCase()}`,
            bookingId: booking.id,
            userId: booking.userId,
            amount: booking.totalAmount,
            currency: booking.currency,
            method: input.method,
            status: PaymentStatus.PENDING,
            idempotencyKey,
          },
          include: { booking: { select: { code: true } } },
        });
        return this.response(payment);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async get(id: string, user: AuthenticatedUser) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, booking: { userId: user.id } },
      select: { method: true },
    });
    if (!payment) throw new NotFoundException('Không tìm thấy thanh toán.');
    if (payment.method === PaymentMethod.PAY_AT_HOTEL) {
      return this.getManual(id, user.id);
    }
    return this.status(id, user);
  }

  private async getManual(id: string, userId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, userId },
      include: { booking: { select: { code: true } } },
    });
    if (!payment) throw new NotFoundException('Không tìm thấy thanh toán.');
    return this.response(payment);
  }

  async getByBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      select: { id: true },
    });
    if (!booking)
      throw new NotFoundException('Không tìm thấy booking của bạn.');
    const payment = await this.prisma.payment.findFirst({
      where: { bookingId, userId, method: PaymentMethod.PAY_AT_HOTEL },
      include: { booking: { select: { code: true } } },
    });
    if (!payment) throw new NotFoundException('Booking chưa có thanh toán.');
    return this.response(payment);
  }

  private response(payment: {
    id: string;
    reference: string | null;
    bookingId: string;
    amount: Prisma.Decimal;
    currency: string;
    method: PaymentMethod | null;
    status: PaymentStatus;
    createdAt: Date;
    booking: { code: string };
  }) {
    return {
      id: payment.id,
      reference: payment.reference ?? '',
      bookingId: payment.bookingId,
      bookingCode: payment.booking.code,
      amount: payment.amount,
      currency: payment.currency,
      method: payment.method ?? PaymentMethod.PAY_AT_HOTEL,
      status: payment.status,
      instructions: PAY_AT_HOTEL_INSTRUCTIONS,
      createdAt: payment.createdAt,
    };
  }
}
