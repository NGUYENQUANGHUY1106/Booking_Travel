import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  BookingPaymentMethod,
  HotelStatus,
  PaymentStatus,
  Prisma,
  RoomStatus,
  UserRole,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  BookingQuoteToken,
  policyFingerprint,
  type TravelChatQuoteBinding,
} from './booking-quote-token';
import { AuditService } from '../../common/authorization/audit.service';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { BookingQueryDto } from './dto/booking-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { QuoteBookingDto } from './dto/quote-booking.dto';
import { PricingService } from '../pricing/pricing.service';
import { PlatformVouchersService } from '../promotions/platform-vouchers.service';
import { OwnerPromotionsService } from '../promotions/owner-promotions.service';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';
import { simulatorConfigured } from '../payments/simulator-signature';
import { sePayAvailable } from '../payments/sepay';
import {
  loadInventoryDays,
  minimumAvailable,
  publicStayDates,
  todayInVietnam,
} from '../rooms/inventory';

const MILLISECONDS_PER_DAY = 86_400_000;
const DEFAULT_HOLD_TTL_SECONDS = 900;
const BOOKING_CREATE_TRANSACTION_TIMEOUT_MS = 15_000;
const QR_ELIGIBLE_STATUSES: BookingStatus[] = [BookingStatus.CONFIRMED];
const CANCELLABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING_PAYMENT,
  BookingStatus.CONFIRMED,
];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    private readonly audit: AuditService,
    private readonly pricing: PricingService,
    private readonly quoteTokens: BookingQuoteToken = new BookingQuoteToken(),
    private readonly vouchers: PlatformVouchersService = new PlatformVouchersService(
      prisma,
    ),
    private readonly ownerPromotions: OwnerPromotionsService = new OwnerPromotionsService(
      prisma,
    ),
  ) {}

  async list(query: BookingQueryDto, user: AuthenticatedUser) {
    let where: Prisma.BookingWhereInput;
    if (user.role === UserRole.USER) {
      if (query.userId && query.userId !== user.id) {
        throw new ForbiddenException('Không được xem booking của người khác.');
      }
      where = { userId: user.id, hotelId: query.hotelId, status: query.status };
    } else if (user.role === UserRole.HOTEL_OWNER) {
      if (query.userId === user.id) {
        where = {
          userId: user.id,
          hotelId: query.hotelId,
          status: query.status,
        };
      } else {
        if (query.hotelId)
          await this.authorization.assertHotelOwner(query.hotelId, user);
        where = {
          hotel: { ownerId: user.id },
          hotelId: query.hotelId,
          userId: query.userId,
          status: query.status,
        };
      }
    } else if (
      user.role === UserRole.ADMIN &&
      user.permissions.includes('BOOKING_SUPPORT')
    ) {
      where = {
        userId: query.userId,
        hotelId: query.hotelId,
        status: query.status,
      };
    } else {
      throw new ForbiddenException('Bạn không có quyền xem danh sách booking.');
    }

    const bookings = await this.prisma.booking.findMany({
      where,
      omit: {
        ownerInternalNote: true,
        ownerNoteUpdatedAt: true,
        ownerNoteUpdatedBy: true,
      },
      include: {
        hotel: { select: { id: true, ownerId: true } },
        room: { select: { id: true, name: true, type: true } },
        user: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return bookings.map((booking) => ({
      ...booking,
      hotel: {
        ...booking.hotel,
        name: booking.hotelNameSnapshot,
        address: booking.hotelAddressSnapshot,
      },
      room: {
        ...booking.room,
        name: booking.roomNameSnapshot,
        type: booking.roomTypeSnapshot,
      },
    }));
  }

  async get(id: string, user: AuthenticatedUser) {
    await this.authorization.assertBookingAccess(id, user, 'read');
    const where: Prisma.BookingWhereInput =
      user.role === UserRole.ADMIN
        ? { id }
        : user.role === UserRole.HOTEL_OWNER
          ? { id, OR: [{ userId: user.id }, { hotel: { ownerId: user.id } }] }
          : { id, userId: user.id };
    const booking = await this.prisma.booking.findFirst({
      where,
      omit: {
        ownerInternalNote: true,
        ownerNoteUpdatedAt: true,
        ownerNoteUpdatedBy: true,
      },
      include: {
        hotel: { select: { id: true, ownerId: true } },
        room: true,
        user: { select: { id: true, fullName: true, email: true } },
        payments: {
          select: {
            id: true,
            reference: true,
            provider: true,
            method: true,
            status: true,
            amount: true,
            currency: true,
            paidAt: true,
            succeededAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy booking.');
    return {
      ...booking,
      hotel: {
        ...booking.hotel,
        name: booking.hotelNameSnapshot,
        address: booking.hotelAddressSnapshot,
      },
      room: {
        ...booking.room,
        name: booking.roomNameSnapshot,
        type: booking.roomTypeSnapshot,
      },
      latestPayment: booking.payments[0] ?? null,
      payments: undefined,
      qrAvailable: QR_ELIGIBLE_STATUSES.includes(booking.status),
      cancellation: {
        allowed:
          CANCELLABLE_BOOKING_STATUSES.includes(booking.status) &&
          booking.checkIn.toISOString().slice(0, 10) > todayInVietnam(),
        deadlineDate: new Date(booking.checkIn.getTime() - MILLISECONDS_PER_DAY)
          .toISOString()
          .slice(0, 10),
        rule: 'BEFORE_CHECK_IN_DATE' as const,
      },
    };
  }

  async cancel(id: string, user: AuthenticatedUser, input: CancelBookingDto) {
    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${id} FOR UPDATE`;
      const booking = await transaction.booking.findFirst({
        where: { id, userId: user.id },
        include: {
          payments: {
            where: {
              status: { in: [PaymentStatus.PAID, PaymentStatus.SUCCESS] },
            },
          },
        },
      });
      if (!booking) throw new NotFoundException('Không tìm thấy booking.');

      const totalPaid = booking.payments.reduce(
        (sum, payment) => sum.add(payment.amount),
        new Prisma.Decimal(0),
      );
      const paidAmount = Prisma.Decimal.min(totalPaid, booking.totalAmount);
      if (booking.status === BookingStatus.CANCELLED) {
        return this.cancellationResult(
          booking,
          booking.cancellationFee ?? new Prisma.Decimal(0),
          booking.refundEstimate ?? paidAmount,
          true,
        );
      }
      if (!CANCELLABLE_BOOKING_STATUSES.includes(booking.status)) {
        throw new ConflictException({
          code: 'BOOKING_NOT_CANCELLABLE',
          message: 'Trạng thái booking hiện tại không cho phép hủy.',
        });
      }

      const [{ now, today }] = await transaction.$queryRaw<
        { now: Date; today: Date }[]
      >`SELECT statement_timestamp() AS now, (statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`;
      if (booking.checkIn <= today) {
        throw new ConflictException({
          code: 'CANCELLATION_CUTOFF_PASSED',
          message:
            'Chỉ được hủy trước ngày nhận phòng. Booking đã đến ngày check-in.',
        });
      }

      const cancellationFee = new Prisma.Decimal(0);
      const refundEstimate = paidAmount;
      const updated = await transaction.booking.updateMany({
        where: {
          id,
          userId: user.id,
          status: booking.status,
          checkIn: { gt: today },
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancellationReason: input.reason.trim(),
          cancellationFee,
          refundEstimate,
          cancelledAt: now,
        },
      });
      if (!updated.count) {
        throw new ConflictException({
          code: 'BOOKING_STATE_CHANGED',
          message: 'Booking vừa thay đổi trạng thái. Vui lòng tải lại.',
        });
      }
      await transaction.payment.updateMany({
        where: { bookingId: id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.CANCELLED, cancelledAt: now },
      });
      await this.vouchers.settle(transaction, id, 'RELEASED');

      return this.cancellationResult(
        {
          ...booking,
          status: BookingStatus.CANCELLED,
          cancellationReason: input.reason.trim(),
          cancelledAt: now,
        },
        cancellationFee,
        refundEstimate,
        false,
      );
    });
    this.audit.recordSuccess(user, 'BOOKING_CANCEL', 'BOOKING', id);
    return result;
  }

  async create(user: AuthenticatedUser, input: CreateBookingDto) {
    const method = input.paymentMethod ?? BookingPaymentMethod.PAY_AT_HOTEL;
    const requiresPayment = method !== BookingPaymentMethod.PAY_AT_HOTEL;
    if (
      input.paymentMethod === BookingPaymentMethod.SIMULATOR &&
      !simulatorConfigured()
    )
      throw new ConflictException({
        code: 'PAYMENT_PROVIDER_UNAVAILABLE',
        message: 'Cổng thanh toán mô phỏng chưa được bật.',
      });
    const claims = this.quoteTokens.verify(input.quoteId);
    if (
      claims.userId !== user.id ||
      claims.sessionId !== user.sessionId ||
      claims.roomId !== input.roomId ||
      claims.checkIn !== input.checkIn ||
      claims.checkOut !== input.checkOut ||
      claims.adults !== input.adults ||
      claims.children !== (input.children ?? 0) ||
      claims.roomCount !== (input.roomCount ?? 1)
    ) {
      throw new ConflictException({
        code: 'QUOTE_CONTEXT_MISMATCH',
        message: 'Thông tin đặt phòng đã thay đổi. Vui lòng lấy báo giá mới.',
      });
    }
    const dates = this.stayDates(input.checkIn, input.checkOut);
    const checkIn = dates[0];
    const checkOut = this.parseDate(input.checkOut);
    const nights = Math.round(
      (checkOut.getTime() - checkIn.getTime()) / MILLISECONDS_PER_DAY,
    );
    if (nights < 1) {
      throw new BadRequestException('Ngày trả phòng phải sau ngày nhận phòng.');
    }

    const startedAt = performance.now();
    const bookingTransaction = this.prisma.$transaction(
      async (transaction) => {
        const configuredTtl = Number(
          process.env.BOOKING_HOLD_TTL_SECONDS ?? DEFAULT_HOLD_TTL_SECONDS,
        );
        if (
          !Number.isInteger(configuredTtl) ||
          configuredTtl < 60 ||
          configuredTtl > 3600
        )
          throw new Error(
            'BOOKING_HOLD_TTL_SECONDS must be between 60 and 3600',
          );
        // The hotel lock serializes new bookings with Admin hide/suspend decisions.
        // Always acquire it before the room lock to keep a consistent lock order.
        const hotelRows = await transaction.$queryRaw<{ hotelId: string }[]>`
          SELECT "hotelId" FROM "Room" WHERE "id" = ${input.roomId}
        `;
        if (!hotelRows[0]) throw new NotFoundException('Không tìm thấy phòng.');
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${hotelRows[0].hotelId}))`;
        await transaction.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${input.roomId}))`;
        const existing = await transaction.booking.findUnique({
          where: { quoteId: claims.id },
          omit: {
            ownerInternalNote: true,
            ownerNoteUpdatedAt: true,
            ownerNoteUpdatedBy: true,
          },
        });
        if (existing) {
          if (
            existing.userId === user.id &&
            existing.paymentMethod ===
              (input.paymentMethod ?? BookingPaymentMethod.PAY_AT_HOTEL)
          )
            return existing;
          throw new ConflictException({
            code: 'QUOTE_CONTEXT_MISMATCH',
            message: 'Báo giá không thuộc tài khoản này.',
          });
        }
        if (claims.travelChat) {
          const [record] = await transaction.$queryRaw<
            { revision: string | null }[]
          >`
            SELECT "context"->>'revision' AS revision FROM "AiConversation"
            WHERE id = ${claims.travelChat.conversationId} AND "userId" = ${user.id}
              AND "expiresAt" > NOW() AND "context"->>'kind' = 'travel-chat-v1'
            FOR SHARE
          `;
          if (record?.revision !== String(claims.travelChat.revision))
            throw new ConflictException({
              code: 'QUOTE_CONTEXT_MISMATCH',
              message: 'Phiên trợ lý đã thay đổi. Vui lòng lấy báo giá mới.',
            });
        }
        const room = await transaction.room.findFirst({
          where: {
            id: input.roomId,
            deletedAt: null,
            status: RoomStatus.ACTIVE,
            hotel: {
              deletedAt: null,
              status: HotelStatus.APPROVED,
              isVisible: true,
            },
          },
          include: { hotel: { include: { policy: true } } },
        });
        if (!room)
          throw new NotFoundException(
            'Phòng không tồn tại hoặc đang ngừng bán.',
          );
        if (
          method === BookingPaymentMethod.SEPAY &&
          !sePayAvailable(user.id, room.hotelId)
        )
          throw new ConflictException({
            code: 'PAYMENT_PROVIDER_UNAVAILABLE',
            message: 'SePay chưa khả dụng cho đặt phòng này.',
          });

        const dbUser = await transaction.user.findFirst({
          where: { id: user.id, isActive: true },
          select: { id: true },
        });
        if (!dbUser)
          throw new NotFoundException('Không tìm thấy người đặt phòng.');

        const roomCount = input.roomCount ?? 1;
        if (
          input.adults > room.capacityAdults * roomCount ||
          (input.children ?? 0) > room.capacityChildren * roomCount
        )
          throw new BadRequestException(
            'Số khách vượt quá sức chứa của hạng phòng đã chọn.',
          );
        const days = await loadInventoryDays(
          transaction,
          room.id,
          room.quantity,
          dates,
        );
        if (minimumAvailable(days) < roomCount) {
          throw new ConflictException({
            code: 'ROOM_UNAVAILABLE',
            availableQty: minimumAvailable(days),
            message: 'Không đủ phòng trống. Vui lòng đổi ngày hoặc hạng phòng.',
          });
        }

        const rates = await this.pricing.loadRates(
          transaction,
          room.id,
          room.basePrice,
          dates,
        );
        if (
          rates.length !== dates.length ||
          rates.some((rate) => !rate.price.isFinite() || rate.price.lte(0))
        ) {
          throw new ConflictException({
            code: 'RATE_UNAVAILABLE',
            message: 'Chưa có giá hợp lệ cho toàn bộ kỳ lưu trú.',
          });
        }
        const pricePerNight = rates[0].price;
        const roomSubtotal = rates
          .reduce((sum, rate) => sum.add(rate.price), new Prisma.Decimal(0))
          .mul(roomCount);
        const totalAmount = new Prisma.Decimal(claims.totalAmount);
        if (
          method === BookingPaymentMethod.SEPAY &&
          (room.currency !== 'VND' ||
            !totalAmount.isInteger() ||
            totalAmount.lte(0))
        )
          throw new ConflictException(
            'SePay yêu cầu số tiền VND nguyên và dương.',
          );
        if (
          room.hotelId !== claims.hotelId ||
          room.currency !== claims.currency ||
          (claims.voucher
            ? roomSubtotal.toString() !== claims.voucher.baseAmount ||
              !roomSubtotal.sub(totalAmount).equals(claims.voucher.discount) ||
              totalAmount.lte(0)
            : claims.ownerPromotion
              ? roomSubtotal.toString() !== claims.ownerPromotion.baseAmount ||
                !roomSubtotal
                  .sub(totalAmount)
                  .equals(claims.ownerPromotion.discount) ||
                totalAmount.lte(0)
              : !roomSubtotal.equals(totalAmount))
        ) {
          throw new ConflictException({
            code: 'PRICE_CHANGED',
            message:
              'Giá phòng đã thay đổi. Vui lòng xem báo giá mới trước khi đặt.',
          });
        }
        if (
          policyFingerprint(
            room.hotel.policy?.cancellationPolicy ?? null,
            room.hotel.policy?.refundRules,
          ) !== claims.cancellationPolicyHash
        ) {
          throw new ConflictException({
            code: 'POLICY_CHANGED',
            message: 'Chính sách hủy đã thay đổi. Vui lòng xem lại báo giá.',
          });
        }
        const [{ deadline }] = await transaction.$queryRaw<
          { deadline: Date }[]
        >`
          SELECT statement_timestamp() + (${configuredTtl} * INTERVAL '1 second') AS deadline
        `;
        const booking = await transaction.booking.create({
          data: {
            quoteId: claims.id,
            code: `BT-${randomUUID().slice(0, 8).toUpperCase()}`,
            userId: dbUser.id,
            hotelId: room.hotelId,
            roomId: room.id,
            hotelNameSnapshot: room.hotel.name,
            hotelAddressSnapshot: this.hotelAddress(room.hotel),
            roomNameSnapshot: room.name,
            roomTypeSnapshot: room.type,
            checkIn,
            checkOut,
            adults: input.adults,
            children: input.children ?? 0,
            roomCount,
            nights,
            pricePerNight,
            totalAmount,
            nightlyRatesSnapshot: rates.map((rate) => ({
              date: rate.date,
              price: rate.price.toString(),
              source: rate.source,
              ruleId: rate.ruleId,
            })),
            cancellationPolicySnapshot:
              room.hotel.policy?.cancellationPolicy ?? null,
            refundRulesSnapshot: room.hotel.policy?.refundRules ?? undefined,
            checkInTimeSnapshot: room.hotel.checkInTime,
            checkOutTimeSnapshot: room.hotel.checkOutTime,
            currency: room.currency,
            paymentMethod: method,
            paymentDeadline: requiresPayment ? deadline : null,
            status: requiresPayment
              ? BookingStatus.PENDING_PAYMENT
              : BookingStatus.CONFIRMED,
            guestName: input.guestName.trim(),
            guestEmail: input.guestEmail.trim().toLowerCase(),
            guestPhone: input.guestPhone?.trim(),
            note: input.note?.trim(),
          },
          include: {
            hotel: { select: { id: true, name: true, ownerId: true } },
            room: { select: { id: true, name: true, type: true } },
          },
          omit: {
            ownerInternalNote: true,
            ownerNoteUpdatedAt: true,
            ownerNoteUpdatedBy: true,
          },
        });
        if (claims.ownerPromotion) {
          const reserved = await this.ownerPromotions.reserve(transaction, {
            promotionId: claims.ownerPromotion.id,
            version: claims.ownerPromotion.version,
            expectedDiscount: claims.ownerPromotion.discount,
            bookingId: booking.id,
            hotelId: room.hotelId,
            roomId: room.id,
            currency: room.currency,
            roomCount,
            rates,
            reservedUntil: requiresPayment ? deadline : null,
          });
          return transaction.booking.update({
            where: { id: booking.id },
            data: {
              ownerPromotionSnapshot: {
                source: 'OWNER',
                promotionId: reserved.promotion.id,
                code: reserved.promotion.code,
                title: reserved.promotion.title,
                version: reserved.promotion.version,
                discountType: reserved.promotion.discountType,
                discountValue: reserved.promotion.discountValue.toString(),
                eligibleDates: reserved.eligibleDates,
                eligibleSubtotal: reserved.eligibleSubtotal.toString(),
                baseAmount: roomSubtotal.toString(),
                discountAmount: reserved.discount.toString(),
                finalAmount: totalAmount.toString(),
                currency: room.currency,
              },
            },
            include: {
              hotel: { select: { id: true, name: true, ownerId: true } },
              room: { select: { id: true, name: true, type: true } },
            },
            omit: {
              ownerInternalNote: true,
              ownerNoteUpdatedAt: true,
              ownerNoteUpdatedBy: true,
            },
          });
        }
        if (!claims.voucher) return booking;
        const reserved = await this.vouchers.reserve(transaction, {
          code: claims.voucher.code,
          userId: user.id,
          hotelId: room.hotelId,
          currency: room.currency,
          subtotal: roomSubtotal,
          nights,
          bookingId: booking.id,
          reservedUntil: requiresPayment ? deadline : null,
        });
        if (
          reserved.voucher.id !== claims.voucher.id ||
          reserved.voucher.version !== claims.voucher.version ||
          !reserved.discount.equals(claims.voucher.discount)
        )
          throw new ConflictException({
            code: 'VOUCHER_CHANGED',
            message: 'Ưu đãi đã thay đổi. Vui lòng lấy báo giá mới.',
          });
        return transaction.booking.update({
          where: { id: booking.id },
          data: {
            voucherSnapshot: {
              source: 'PLATFORM',
              voucherId: reserved.voucher.id,
              code: reserved.voucher.code,
              title: reserved.voucher.title,
              discountType: reserved.voucher.discountType,
              discountValue: reserved.voucher.discountValue.toString(),
              maxDiscount: reserved.voucher.maxDiscount?.toString() ?? null,
              baseAmount: roomSubtotal.toString(),
              discountAmount: reserved.discount.toString(),
              finalAmount: totalAmount.toString(),
              currency: room.currency,
              version: reserved.voucher.version,
            },
          },
          include: {
            hotel: { select: { id: true, name: true, ownerId: true } },
            room: { select: { id: true, name: true, type: true } },
          },
          omit: {
            ownerInternalNote: true,
            ownerNoteUpdatedAt: true,
            ownerNoteUpdatedBy: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: BOOKING_CREATE_TRANSACTION_TIMEOUT_MS,
      },
    );
    return bookingTransaction.catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        this.logger.error({
          event: 'booking.create.transaction_failed',
          code: error.code,
          elapsedMs: Math.round(performance.now() - startedAt),
        });
      }
      throw error;
    });
  }

  async quote(
    input: QuoteBookingDto,
    user: AuthenticatedUser,
    travelChat?: TravelChatQuoteBinding,
  ) {
    if (!user.sessionId)
      throw new ForbiddenException(
        'Cần phiên đăng nhập hợp lệ để lấy báo giá.',
      );
    const dates = this.stayDates(input.checkIn, input.checkOut);
    const room = await this.prisma.room.findFirst({
      where: {
        id: input.roomId,
        deletedAt: null,
        status: RoomStatus.ACTIVE,
        hotel: {
          deletedAt: null,
          status: HotelStatus.APPROVED,
          isVisible: true,
        },
      },
      include: { hotel: { include: { policy: true } } },
    });
    if (!room || (input.hotelId && input.hotelId !== room.hotelId))
      throw new NotFoundException({
        code: 'ROOM_NOT_PUBLIC',
        message: 'Hạng phòng không còn mở bán.',
      });
    const roomCount = input.roomCount ?? 1;
    if (
      input.adults > room.capacityAdults * roomCount ||
      (input.children ?? 0) > room.capacityChildren * roomCount
    )
      throw new BadRequestException({
        code: 'INVALID_GUESTS',
        message: 'Số khách vượt quá sức chứa của hạng phòng.',
      });
    const inventory = await loadInventoryDays(
      this.prisma,
      room.id,
      room.quantity,
      dates,
    );
    if (minimumAvailable(inventory) < roomCount)
      throw new ConflictException({
        code: 'ROOM_UNAVAILABLE',
        availableQty: minimumAvailable(inventory),
        message: 'Không đủ phòng trống. Vui lòng đổi ngày hoặc hạng phòng.',
      });
    const rates = await this.pricing.loadRates(
      this.prisma,
      room.id,
      room.basePrice,
      dates,
    );
    if (
      rates.length !== dates.length ||
      rates.some((rate) => !rate.price.isFinite() || rate.price.lte(0))
    ) {
      throw new ConflictException({
        code: 'RATE_UNAVAILABLE',
        message: 'Chưa có giá hợp lệ cho toàn bộ kỳ lưu trú.',
      });
    }
    const roomSubtotal = rates
      .reduce((sum, rate) => sum.add(rate.price), new Prisma.Decimal(0))
      .mul(roomCount);
    const enteredCode = input.voucherCode?.trim().toUpperCase();
    const platformCode = enteredCode
      ? await this.prisma.platformVoucher.findUnique({
          where: { code: enteredCode },
          select: { id: true },
        })
      : null;
    const applied =
      enteredCode && platformCode
        ? await this.vouchers.preview(this.prisma, {
            code: enteredCode,
            userId: user.id,
            hotelId: room.hotelId,
            currency: room.currency,
            subtotal: roomSubtotal,
            nights: dates.length,
          })
        : null;
    // Owner and platform discounts do not stack until a shared funding policy exists.
    const ownerApplied = enteredCode
      ? platformCode
        ? null
        : await this.ownerPromotions.previewCode(this.prisma, enteredCode, {
            hotelId: room.hotelId,
            roomId: room.id,
            currency: room.currency,
            roomCount,
            rates,
          })
      : null;
    const totalAmount = roomSubtotal.sub(
      applied?.discount ?? ownerApplied?.discount ?? 0,
    );
    const issued = this.quoteTokens.issue({
      userId: user.id,
      sessionId: user.sessionId,
      roomId: room.id,
      hotelId: room.hotelId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      children: input.children ?? 0,
      roomCount,
      currency: room.currency,
      totalAmount: totalAmount.toString(),
      travelChat,
      voucher: applied
        ? {
            id: applied.voucher.id,
            code: applied.voucher.code,
            version: applied.voucher.version,
            baseAmount: roomSubtotal.toString(),
            discount: applied.discount.toString(),
          }
        : undefined,
      ownerPromotion: ownerApplied
        ? {
            id: ownerApplied.promotion.id,
            version: ownerApplied.promotion.version,
            baseAmount: roomSubtotal.toString(),
            discount: ownerApplied.discount.toString(),
          }
        : undefined,
      cancellationPolicyHash: policyFingerprint(
        room.hotel.policy?.cancellationPolicy ?? null,
        room.hotel.policy?.refundRules,
      ),
    });
    return {
      ...issued,
      priceChanged: Boolean(
        input.expectedTotalAmount &&
        !totalAmount.equals(input.expectedTotalAmount),
      ),
      hotel: {
        id: room.hotel.id,
        name: room.hotel.name,
        coverImageUrl: room.hotel.coverImageUrl,
        checkInTime: room.hotel.checkInTime,
        checkOutTime: room.hotel.checkOutTime,
      },
      room: { id: room.id, name: room.name, type: room.type },
      roomId: room.id,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights: dates.length,
      roomCount,
      adults: input.adults,
      children: input.children ?? 0,
      currency: room.currency,
      nightlyRates: rates.map((rate) => ({
        date: rate.date,
        rate: rate.price.toString(),
        quantity: roomCount,
        amount: rate.price.mul(roomCount).toString(),
        source: rate.source,
      })),
      roomSubtotal: roomSubtotal.toString(),
      taxes: [],
      fees: [],
      discounts: applied
        ? [
            {
              label: `Mã ${applied.voucher.code} · Booking Travel tài trợ`,
              amount: applied.discount.toString(),
              source: 'PLATFORM',
            },
          ]
        : ownerApplied
          ? [
              {
                label: `Mã ${ownerApplied.promotion.code} · ${ownerApplied.promotion.title} · Khách sạn tài trợ`,
                amount: ownerApplied.discount.toString(),
                source: 'OWNER',
                eligibleDates: ownerApplied.eligibleDates,
              },
            ]
          : [],
      promotionReasonCode: null,
      finalAmount: totalAmount.toString(),
      totalAmount: totalAmount.toString(),
      cancellationPolicy: room.hotel.policy?.cancellationPolicy ?? null,
      paymentMethod: 'PAY_AT_HOTEL',
    };
  }

  async updateStatus(
    id: string,
    user: AuthenticatedUser,
    input: UpdateBookingStatusDto,
  ) {
    if (
      user.role !== UserRole.ADMIN ||
      !user.permissions.includes('BOOKING_SUPPORT')
    ) {
      throw new ForbiddenException(
        'Chỉ quản trị viên được cập nhật trạng thái tại endpoint này.',
      );
    }
    await this.authorization.assertBookingAccess(id, user, 'manage');
    throw new ForbiddenException(
      `Không thể đặt trạng thái ${input.status} tại endpoint này. Dùng quy trình Chủ khách sạn có xác thực và audit.`,
    );
  }

  private parseDate(value: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Ngày nhận hoặc trả phòng không hợp lệ.');
    }
    return date;
  }

  private hotelAddress(hotel: {
    addressLine: string | null;
    ward: string | null;
    district: string | null;
    city: string | null;
    province: string | null;
  }): string {
    return [
      hotel.addressLine,
      hotel.ward,
      hotel.district,
      hotel.city,
      hotel.province,
    ]
      .filter(Boolean)
      .join(', ');
  }

  private cancellationResult(
    booking: {
      id: string;
      code: string;
      status: BookingStatus;
      currency: string;
      cancellationReason: string | null;
      cancellationPolicySnapshot: string | null;
      cancelledAt: Date | null;
    },
    cancellationFee: Prisma.Decimal,
    refundEstimate: Prisma.Decimal,
    alreadyCancelled: boolean,
  ) {
    return {
      bookingId: booking.id,
      code: booking.code,
      status: booking.status,
      reason: booking.cancellationReason,
      cancelledAt: booking.cancelledAt,
      cancellationFee: cancellationFee.toString(),
      refundEstimate: refundEstimate.toString(),
      refundRequired: refundEstimate.gt(0),
      currency: booking.currency,
      inventoryReleased: true,
      cancellationPolicy: booking.cancellationPolicySnapshot,
      alreadyCancelled,
    };
  }

  private stayDates(checkIn: string, checkOut: string): Date[] {
    try {
      return publicStayDates(checkIn, checkOut);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new BadRequestException({
          code: 'INVALID_DATES',
          message: 'Ngày nhận/trả phòng không hợp lệ hoặc đã qua.',
        });
      }
      throw error;
    }
  }
}
