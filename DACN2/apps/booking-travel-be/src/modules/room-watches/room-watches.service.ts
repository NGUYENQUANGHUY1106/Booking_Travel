import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, RoomWatch } from '@prisma/client';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { HotelsService } from '../hotels/hotels.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RoomAvailabilityQueryDto } from '../rooms/dto/room-availability-query.dto';
import { publicStayDates, todayInVietnam } from '../rooms/inventory';
import { RoomsService } from '../rooms/rooms.service';

const CHECK_INTERVAL = 60_000;
const COOLDOWN = 24 * 60 * 60_000;

export class RoomWatchStayDto extends RoomAvailabilityQueryDto {
  @IsString()
  @Length(1, 120)
  hotelId!: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  roomId?: string;
}

export class CreatePriceWatchDto extends RoomWatchStayDto {
  @IsOptional()
  @Matches(/^\d{1,13}(\.\d{1,2})?$/)
  targetPrice?: string;

  @IsOptional()
  @Matches(/^([1-9]|[1-9]\d)$/)
  discountPercent?: string;
}

@Injectable()
export class RoomWatchesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RoomWatchesService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly db: PrismaService,
    private readonly hotels: HotelsService,
    private readonly rooms: RoomsService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.sweep(), CHECK_INTERVAL);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async list(userId: string) {
    const watches = await this.db.roomWatch.findMany({
      where: { userId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    const [hotels, rooms] = await Promise.all([
      this.db.hotel.findMany({
        where: {
          id: { in: watches.map((watch) => watch.hotelId) },
          status: 'APPROVED',
          isVisible: true,
          deletedAt: null,
        },
        select: { id: true, name: true },
      }),
      this.db.room.findMany({
        where: {
          id: {
            in: watches.flatMap((watch) =>
              watch.roomId ? [watch.roomId] : [],
            ),
          },
          status: 'ACTIVE',
          deletedAt: null,
        },
        select: { id: true, name: true },
      }),
    ]);
    const hotelNames = new Map(hotels.map(({ id, name }) => [id, name]));
    const roomNames = new Map(rooms.map(({ id, name }) => [id, name]));
    return watches.map((watch) => ({
      ...watch,
      hotelName: hotelNames.get(watch.hotelId),
      roomName:
        watch.roomId && hotelNames.has(watch.hotelId)
          ? roomNames.get(watch.roomId)
          : undefined,
    }));
  }

  private async evaluate(input: RoomWatchStayDto) {
    if (input.roomId) {
      const room = await this.db.room.findFirst({
        where: { id: input.roomId, hotelId: input.hotelId },
        select: { id: true },
      });
      if (!room)
        throw new NotFoundException('Hạng phòng không thuộc khách sạn.');
      const availability = await this.rooms.availability(room.id, input);
      return {
        available: availability.canBook,
        capacityFits: availability.capacityFits,
        amount: availability.canBook
          ? availability.rateSummary.totalRoomAmount
          : null,
        currency: availability.currency,
      };
    }

    const [hotel] = await this.hotels.list(
      {
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.adults,
        children: input.children,
        rooms: input.quantity,
      },
      undefined,
      [input.hotelId],
      true,
    );
    if (!hotel) throw new NotFoundException('Khách sạn không còn công khai.');
    return {
      available: hotel.stayPriceFrom != null,
      capacityFits: true,
      amount: hotel.stayPriceFrom
        ? new Prisma.Decimal(hotel.stayPriceFrom)
        : null,
      currency: hotel.stayCurrency ?? hotel.currency,
    };
  }

  private stayData(input: RoomWatchStayDto, kind: string, userId: string) {
    const quantity = input.quantity ?? 1;
    const adults = input.adults ?? 1;
    const children = input.children ?? 0;
    const roomId = input.roomId ?? null;
    const key = JSON.stringify([
      kind,
      input.hotelId,
      roomId,
      input.checkIn,
      input.checkOut,
      quantity,
      adults,
      children,
    ]);
    return {
      userId,
      kind,
      key,
      hotelId: input.hotelId,
      roomId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      quantity,
      adults,
      children,
    };
  }

  async createPrice(userId: string, input: CreatePriceWatchDto) {
    publicStayDates(input.checkIn, input.checkOut);
    if (Boolean(input.targetPrice) === Boolean(input.discountPercent))
      throw new BadRequestException('Chọn giá mục tiêu hoặc phần trăm giảm.');
    const data = this.stayData(input, 'PRICE', userId);
    const current = await this.evaluate(input);
    if (!current.amount || !current.currency)
      throw new BadRequestException(
        'Chưa có giá đặt phòng cho kỳ lưu trú đã chọn.',
      );
    const target = input.targetPrice
      ? new Prisma.Decimal(input.targetPrice)
      : current.amount
          .mul(100 - Number(input.discountPercent))
          .div(100)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
    if (target.lte(0) || target.gte(current.amount))
      throw new BadRequestException(
        'Giá mục tiêu phải lớn hơn 0 và thấp hơn giá hiện tại.',
      );
    const threshold = {
      baseline: current.amount,
      target,
      currency: current.currency,
    };
    return this.db.roomWatch.upsert({
      where: { userId_key: { userId, key: data.key } },
      create: { ...data, ...threshold },
      update: {},
    });
  }

  async pause(userId: string, id: string, paused: boolean) {
    const result = await this.db.roomWatch.updateMany({
      where: {
        userId,
        id,
        state: paused ? 'ACTIVE' : 'PAUSED',
        checkIn: { gte: todayInVietnam() },
      },
      data: { state: paused ? 'PAUSED' : 'ACTIVE', nextCheckAt: new Date() },
    });
    if (!result.count)
      throw new NotFoundException('Theo dõi không còn khả dụng.');
    return { state: paused ? 'PAUSED' : 'ACTIVE' };
  }

  async remove(userId: string, id: string) {
    const result = await this.db.roomWatch.deleteMany({
      where: { userId, id },
    });
    if (!result.count) throw new NotFoundException('Không tìm thấy theo dõi.');
    return { removed: true };
  }

  async sweep(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.db.roomWatch.updateMany({
        where: {
          state: { in: ['ACTIVE', 'PAUSED'] },
          checkIn: { lt: todayInVietnam() },
        },
        data: { state: 'EXPIRED' },
      });
      const batch = await this.db.roomWatch.findMany({
        where: { state: 'ACTIVE', nextCheckAt: { lte: now } },
        orderBy: [{ nextCheckAt: 'asc' }, { id: 'asc' }],
        take: 100,
      });
      for (const watch of batch) {
        try {
          await this.check(watch, now);
        } catch {
          this.logger.warn(`Không kiểm tra được theo dõi phòng ${watch.id}`);
        }
      }
    } catch {
      this.logger.warn('Không chạy được lượt kiểm tra theo dõi phòng.');
    } finally {
      this.running = false;
    }
  }

  private async check(watch: RoomWatch, now: Date) {
    const where = { id: watch.id, state: 'ACTIVE', updatedAt: watch.updatedAt };
    const nextCheckAt = new Date(now.getTime() + CHECK_INTERVAL);
    const claimed = await this.db.roomWatch.updateMany({
      where,
      data: { nextCheckAt },
    });
    if (!claimed.count) return;
    const currentWhere = { id: watch.id, state: 'ACTIVE', nextCheckAt };
    let current: Awaited<ReturnType<RoomWatchesService['evaluate']>>;
    try {
      current = await this.evaluate({
        ...watch,
        roomId: watch.roomId ?? undefined,
      });
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      await this.db.roomWatch.updateMany({
        where: currentWhere,
        data: { state: 'CLOSED' },
      });
      return;
    }

    const amount = current.amount;
    if (!isPriceDrop(watch, amount, current.currency, now) || !amount) return;

    const type = 'PRICE_DROP';
    const channels = await this.notifications.notificationChannels(
      watch.userId,
      type,
    );
    if (!channels.inApp && !channels.push) return;
    const title = 'Giá phòng đã giảm';
    const body = `Tổng giá ${watch.checkIn} – ${watch.checkOut}: ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: watch.currency ?? 'VND' }).format(amount.toNumber())}. Kiểm tra lại khi đặt phòng.`;
    const data = {
      route: `/user/screen/price-alerts?watchId=${encodeURIComponent(watch.id)}`,
      checkIn: watch.checkIn,
      checkOut: watch.checkOut,
      quantity: watch.quantity,
      adults: watch.adults,
      children: watch.children,
      price: amount.toString(),
      currency: watch.currency,
    };
    const sent = await this.db.$transaction(async (tx) => {
      const result = await tx.roomWatch.updateMany({
        where: currentWhere,
        data: { lastPrice: amount, lastSentAt: now },
      });
      if (!result.count) return false;
      if (channels.inApp)
        await tx.userNotification.create({
          data: { userId: watch.userId, type, title, body, data },
        });
      return true;
    });
    if (
      sent &&
      channels.push &&
      (await this.notifications.notificationChannels(watch.userId, type)).push
    )
      await this.notifications.sendExpoPush(watch.userId, title, body, data);
  }
}

export function isPriceDrop(
  watch: Pick<
    RoomWatch,
    'target' | 'baseline' | 'lastPrice' | 'lastSentAt' | 'currency'
  >,
  amount: Prisma.Decimal | null,
  currency: string | null,
  now: Date,
) {
  return Boolean(
    amount &&
    watch.target &&
    watch.baseline &&
    currency === watch.currency &&
    amount.lte(watch.target) &&
    amount.lt(watch.baseline) &&
    (!watch.lastPrice || amount.lt(watch.lastPrice)) &&
    (!watch.lastSentAt ||
      now.getTime() - watch.lastSentAt.getTime() >= COOLDOWN),
  );
}
