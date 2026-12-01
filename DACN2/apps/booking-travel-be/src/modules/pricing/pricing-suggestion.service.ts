import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  HotelStatus,
  PricingSuggestionStatus,
  Prisma,
  RoomStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  inventoryDate,
  loadInventoryDays,
  todayInVietnam,
} from '../rooms/inventory';
import { PricingService } from './pricing.service';
import { pricingDates } from './pricing.domain';
import type { ConfirmedSuggestionNightDto } from './pricing-suggestion.dto';

export type SuggestedNight = {
  date: string;
  currentPrice: string;
  suggestedPrice: string | null;
  source: string;
  confirmedRooms: number;
  sellableRooms: number;
  occupancyPercent: number | null;
  confidence: 'LOW' | 'MEDIUM';
  reasons: string[];
  warnings: string[];
  canApply: boolean;
};

const CONFIG = {
  algorithmVersion: 'occupancy-rules-v1',
  maxNights: 14,
  expiresMinutes: 15,
  lowThreshold: 25,
  highThreshold: 80,
  adjustmentPercent: 5,
  minPrice: 50_000,
  maxPrice: 100_000_000,
  roundTo: 10_000,
} as const;
const SOURCE_LABELS: Record<string, string> = {
  BASE: 'giá chuẩn',
  DATE: 'giá theo ngày',
  HOLIDAY: 'giá ngày lễ',
  SEASON: 'giá theo mùa',
  WEEKDAY: 'giá ngày thường',
  WEEKEND: 'giá cuối tuần',
};
type Db = Prisma.TransactionClient | PrismaService;

@Injectable()
export class PricingSuggestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  private async ownedRoom(
    db: Db,
    user: AuthenticatedUser,
    hotelId: string,
    roomId: string,
  ) {
    const room = await db.room.findFirst({
      where: {
        id: roomId,
        hotelId,
        deletedAt: null,
        hotel: { deletedAt: null },
      },
      select: {
        id: true,
        hotelId: true,
        basePrice: true,
        currency: true,
        quantity: true,
        pricingVersion: true,
        status: true,
        hotel: { select: { ownerId: true, status: true } },
      },
    });
    if (!room)
      throw new NotFoundException('Không tìm thấy hạng phòng trong khách sạn.');
    if (room.hotel.ownerId !== user.id)
      throw new ForbiddenException('Bạn không sở hữu hạng phòng này.');
    return room;
  }

  async generate(
    user: AuthenticatedUser,
    hotelId: string,
    roomId: string,
    startDate: string,
    endDateExclusive: string,
  ) {
    const dates = pricingDates(startDate, endDateExclusive);
    if (dates.length > CONFIG.maxNights)
      throw new BadRequestException(
        `Chỉ gợi ý tối đa ${CONFIG.maxNights} đêm mỗi lần.`,
      );
    if (startDate < todayInVietnam())
      throw new BadRequestException(
        'Chỉ gợi ý giá cho ngày hôm nay hoặc tương lai.',
      );
    const room = await this.ownedRoom(this.prisma, user, hotelId, roomId);
    const [rates, inventory, confirmed, historicalCount] = await Promise.all([
      this.pricing.loadRates(this.prisma, roomId, room.basePrice, dates),
      loadInventoryDays(this.prisma, roomId, room.quantity, dates),
      this.prisma.booking.findMany({
        where: {
          roomId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN] },
          checkIn: { lt: inventoryDate(endDateExclusive) },
          checkOut: { gt: inventoryDate(startDate) },
        },
        select: { checkIn: true, checkOut: true, roomCount: true },
      }),
      this.prisma.booking.count({
        where: {
          roomId,
          status: BookingStatus.COMPLETED,
          checkOut: { gte: new Date(Date.now() - 180 * 86_400_000) },
        },
      }),
    ]);
    const nights: SuggestedNight[] = dates.map((date, index) => {
      const day = inventory[index];
      const sold = confirmed.reduce(
        (sum, booking) =>
          sum +
          (booking.checkIn <= date && booking.checkOut > date
            ? booking.roomCount
            : 0),
        0,
      );
      const sellableRooms = Math.max(0, day.effectiveCapacity - day.blocked);
      const occupancyPercent = sellableRooms
        ? Math.min(100, Math.round((100 * sold) / sellableRooms))
        : null;
      const currentPrice = rates[index].price;
      const canApply =
        room.currency === 'VND' &&
        room.status === RoomStatus.ACTIVE &&
        room.hotel.status === HotelStatus.APPROVED &&
        day.available > 0 &&
        sellableRooms > 0 &&
        currentPrice.gt(0);
      const warnings: string[] = [];
      if (!canApply)
        warnings.push(
          'Hạng phòng hoặc đêm này không còn mở bán; không thể áp dụng gợi ý.',
        );
      if (room.currency !== 'VND')
        warnings.push('Bộ giới hạn giá hiện chỉ hỗ trợ VND.');
      if (day.booked > sold)
        warnings.push(
          'Có giữ chỗ hoặc booking chờ thanh toán; chúng ảnh hưởng phòng trống nhưng không tính vào lấp đầy đã bán.',
        );
      if (historicalCount < 10)
        warnings.push(
          'Chưa đủ 10 booking hoàn tất để đánh giá xu hướng và ADR lịch sử.',
        );
      warnings.push(
        'Không có dữ liệu so sánh booking pace hoặc đối thủ; không ước tính doanh thu.',
      );
      let adjustment = 0;
      if (occupancyPercent !== null && occupancyPercent >= CONFIG.highThreshold)
        adjustment = CONFIG.adjustmentPercent;
      else if (
        occupancyPercent !== null &&
        occupancyPercent <= CONFIG.lowThreshold
      )
        adjustment = -CONFIG.adjustmentPercent;
      const raw = currentPrice.toNumber() * (1 + adjustment / 100);
      const limited = Math.max(CONFIG.minPrice, Math.min(CONFIG.maxPrice, raw));
      if (limited !== raw)
        warnings.push('Đề xuất đã được giới hạn theo khoảng giá an toàn.');
      const rounded = Math.round(limited / CONFIG.roundTo) * CONFIG.roundTo;
      const reasons = [
        `Giá hiệu lực từ ${SOURCE_LABELS[rates[index].source] ?? 'quy tắc hiện tại'} là ${currentPrice.toFixed(0)} VND.`,
        occupancyPercent === null
          ? 'Không có phòng có thể bán để tính lấp đầy.'
          : `${sold}/${sellableRooms} phòng có thể bán đã có booking xác nhận (${occupancyPercent}%).`,
        adjustment === 0
          ? 'Giữ giá hiện tại theo quy tắc thận trọng.'
          : `Điều chỉnh ${adjustment > 0 ? '+' : ''}${adjustment}% theo tỷ lệ lấp đầy đã xác nhận.`,
      ];
      const withinGuardrail =
        rounded >= 50_000 &&
        rounded <= 100_000_000 &&
        rounded >= currentPrice.toNumber() * 0.8 &&
        rounded <= currentPrice.toNumber() * 1.2;
      if (!withinGuardrail)
        warnings.push(
          'Giá sau làm tròn vượt giới hạn thay đổi 20%; không thể áp dụng.',
        );
      return {
        date: day.date,
        currentPrice: currentPrice.toFixed(0),
        suggestedPrice: canApply && withinGuardrail ? String(rounded) : null,
        source: rates[index].source,
        confirmedRooms: sold,
        sellableRooms,
        occupancyPercent,
        confidence: 'LOW',
        reasons,
        warnings,
        canApply: canApply && withinGuardrail,
      };
    });
    const generatedAt = new Date();
    const suggestion = await this.prisma.pricingSuggestion.create({
      data: {
        hotelId,
        roomId,
        ownerId: user.id,
        startDate: inventoryDate(startDate),
        endDateExclusive: inventoryDate(endDateExclusive),
        pricingVersion: room.pricingVersion,
        algorithmVersion: CONFIG.algorithmVersion,
        nights,
        expiresAt: new Date(
          generatedAt.getTime() + CONFIG.expiresMinutes * 60_000,
        ),
      },
    });
    return {
      id: suggestion.id,
      status: suggestion.status,
      generatedAt: suggestion.generatedAt,
      expiresAt: suggestion.expiresAt,
      pricingVersion: suggestion.pricingVersion,
      nights,
      currency: room.currency,
    };
  }

  async get(
    user: AuthenticatedUser,
    hotelId: string,
    roomId: string,
    id: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${roomId}))`;
      const room = await this.ownedRoom(tx, user, hotelId, roomId);
      const suggestion = await tx.pricingSuggestion.findFirst({
        where: { id, roomId, hotelId, ownerId: user.id },
      });
      if (!suggestion)
        throw new NotFoundException('Không tìm thấy gợi ý giá của bạn.');
      const stale =
        suggestion.status !== PricingSuggestionStatus.CREATED ||
        suggestion.expiresAt <= new Date() ||
        suggestion.pricingVersion !== room.pricingVersion;
      if (suggestion.status === PricingSuggestionStatus.CREATED && stale) {
        const expired = await tx.pricingSuggestion.update({
          where: { id },
          data: { status: PricingSuggestionStatus.EXPIRED },
        });
        return { ...expired, stale: true };
      }
      return { ...suggestion, stale };
    });
  }

  async dismiss(
    user: AuthenticatedUser,
    hotelId: string,
    roomId: string,
    id: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${roomId}))`;
      await this.ownedRoom(tx, user, hotelId, roomId);
      const result = await tx.pricingSuggestion.updateMany({
        where: {
          id,
          roomId,
          hotelId,
          ownerId: user.id,
          status: PricingSuggestionStatus.CREATED,
        },
        data: {
          status: PricingSuggestionStatus.DISMISSED,
          decidedAt: new Date(),
          decidedById: user.id,
        },
      });
      if (!result.count)
        throw new ConflictException('Gợi ý đã được xử lý hoặc không tồn tại.');
      return { id, status: PricingSuggestionStatus.DISMISSED };
    });
  }

  async apply(
    user: AuthenticatedUser,
    hotelId: string,
    roomId: string,
    id: string,
    nights: ConfirmedSuggestionNightDto[],
    requestId: string,
  ) {
    if (!requestId || requestId.length < 8)
      throw new BadRequestException('Mã xác nhận không hợp lệ.');
    return this.pricing.applySuggestion(
      user,
      hotelId,
      roomId,
      id,
      nights,
      requestId,
    );
  }
}
