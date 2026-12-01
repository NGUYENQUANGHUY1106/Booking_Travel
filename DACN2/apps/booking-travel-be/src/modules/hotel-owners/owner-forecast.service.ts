import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingPaymentMethod,
  BookingStatus,
  PaymentStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { resolveNightlyRates } from '../pricing/pricing.domain';
import { loadInventoryForRooms } from '../rooms/inventory';
import { dashboardPeriod } from './owner-dashboard.service';
import { OwnerAnalyticsService } from './owner-analytics.service';
import { OwnerForecastQueryDto } from './dto/owner-forecast-query.dto';
import { forecastOccupancy } from './owner-forecast.domain';

const DAY_MS = 86_400_000;
const VERSION = 'owner-forecast-weekday-v4';
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
const addDays = (date: string, count: number) =>
  dateOnly(new Date(day(date).getTime() + count * DAY_MS));
const paid = (payment: {
  method: string | null;
  status: PaymentStatus;
  collectedById: string | null;
}) =>
  payment.method === 'PAY_AT_HOTEL'
    ? Boolean(payment.collectedById) &&
      (
        [
          PaymentStatus.PAID,
          PaymentStatus.PARTIALLY_REFUNDED,
          PaymentStatus.REFUNDED,
        ] as PaymentStatus[]
      ).includes(payment.status)
    : (
        [
          PaymentStatus.SUCCESS,
          PaymentStatus.PARTIALLY_REFUNDED,
          PaymentStatus.REFUNDED,
        ] as PaymentStatus[]
      ).includes(payment.status);

@Injectable()
export class OwnerForecastService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: OwnerAnalyticsService,
  ) {}

  private async scope(
    ownerId: string,
    query: Pick<OwnerForecastQueryDto, 'hotelId' | 'roomId'>,
  ) {
    const hotels = await this.prisma.hotel.findMany({
      where: {
        ownerId,
        deletedAt: null,
        ...(query.hotelId ? { id: query.hotelId } : {}),
      },
      select: { id: true, name: true, createdAt: true },
      orderBy: { id: 'asc' },
      take: 101,
    });
    if (query.hotelId && !hotels.length)
      throw new NotFoundException(
        'Không tìm thấy khách sạn trong phạm vi quản lý.',
      );
    if (hotels.length > 100)
      throw new BadRequestException('Tối đa 100 khách sạn cho một báo cáo.');
    if (query.roomId && !query.hotelId)
      throw new BadRequestException('Lọc hạng phòng cần chọn khách sạn.');
    if (
      query.roomId &&
      !(await this.prisma.room.findFirst({
        where: {
          id: query.roomId,
          hotelId: query.hotelId,
          hotel: { ownerId, deletedAt: null },
        },
        select: { id: true },
      }))
    )
      throw new NotFoundException(
        'Không tìm thấy hạng phòng trong phạm vi quản lý.',
      );
    return hotels;
  }

  async get(ownerId: string, query: OwnerForecastQueryDto, refresh = false) {
    const period = dashboardPeriod(query);
    const length =
      (day(period.dateTo).getTime() - day(period.dateFrom).getTime()) / DAY_MS +
      1;
    if (period.dateFrom <= period.today || length > 90)
      throw new BadRequestException('Dự báo từ ngày mai, tối đa 90 ngày.');
    const hotels = await this.scope(ownerId, query);
    const start = day(period.dateFrom);
    const endExclusive = day(addDays(period.dateTo, 1));
    const latest = refresh
      ? null
      : await this.prisma.ownerForecastResult.findFirst({
          where: {
            ownerId,
            hotelId: query.hotelId ?? null,
            roomId: query.roomId ?? null,
            horizonStart: start,
            horizonEnd: day(period.dateTo),
            version: VERSION,
            expiresAt: { gt: new Date() },
          },
          orderBy: { generatedAt: 'desc' },
        });
    if (latest) {
      const snapshot = latest.result as Record<string, unknown>;
      if (
        JSON.stringify(snapshot.hotelIds) ===
        JSON.stringify(hotels.map((hotel) => hotel.id))
      )
        return {
          ...snapshot,
          id: latest.id,
          generatedAt: latest.generatedAt.toISOString(),
          expiresAt: latest.expiresAt.toISOString(),
        };
    }

    const historicalFrom = addDays(period.today, -56);
    const historicalTo = addDays(period.today, -1);
    const filter = {
      hotelId: query.hotelId,
      roomId: query.roomId,
      timeZone: query.timeZone,
      granularity: 'DAY' as const,
    };
    const [historical, current, rooms, candidates, settled] = await Promise.all(
      [
        this.analytics.get(ownerId, {
          ...filter,
          dateFrom: historicalFrom,
          dateTo: historicalTo,
        }),
        this.analytics.get(ownerId, {
          ...filter,
          dateFrom: period.dateFrom,
          dateTo: period.dateTo,
        }),
        this.prisma.room.findMany({
          where: {
            hotelId: { in: hotels.map((hotel) => hotel.id) },
            ...(query.roomId ? { id: query.roomId } : {}),
            deletedAt: null,
            status: 'ACTIVE',
            hotel: {
              ownerId,
              deletedAt: null,
              status: 'APPROVED',
              isVisible: true,
            },
          },
          select: {
            id: true,
            hotelId: true,
            quantity: true,
            basePrice: true,
            createdAt: true,
          },
        }),
        this.prisma.booking.findMany({
          where: {
            hotelId: { in: hotels.map((hotel) => hotel.id) },
            ...(query.roomId ? { roomId: query.roomId } : {}),
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN] },
            paymentMethod: BookingPaymentMethod.PAY_AT_HOTEL,
            checkIn: { gte: start, lt: endExclusive },
          },
          select: {
            checkIn: true,
            totalAmount: true,
            payments: {
              select: { method: true, status: true, collectedById: true },
            },
          },
        }),
        this.prisma.booking.findMany({
          where: {
            hotelId: { in: hotels.map((hotel) => hotel.id) },
            ...(query.roomId ? { roomId: query.roomId } : {}),
            status: { in: [BookingStatus.COMPLETED, BookingStatus.CHECKED_IN] },
            paymentMethod: BookingPaymentMethod.PAY_AT_HOTEL,
            checkIn: {
              gte: day(addDays(period.today, -90)),
              lt: day(period.today),
            },
          },
          select: {
            payments: {
              select: { method: true, status: true, collectedById: true },
            },
          },
          take: 1000,
        }),
      ],
    );

    const dates = Array.from({ length }, (_, i) => addDays(period.dateFrom, i));
    const [rules, inventory] = await Promise.all([
      this.prisma.roomPricingRule.findMany({
        where: {
          roomId: { in: rooms.map((room) => room.id) },
          active: true,
          startDate: { lt: endExclusive },
          endDateExclusive: { gt: start },
        },
      }),
      loadInventoryForRooms(this.prisma, rooms, dates.map(day)),
    ]);
    const nightlyPrice = new Map<string, number>();
    for (const room of rooms) {
      const rates = resolveNightlyRates(
        room.basePrice,
        dates.map(day),
        rules.filter((rule) => rule.roomId === room.id),
      );
      for (const rate of rates)
        nightlyPrice.set(`${rate.date}|${room.id}`, rate.price.toNumber());
    }
    const futurePoints = current.points.map((point) => {
      const sellable = (roomId: string) => {
        const inventoryDay = inventory
          .get(roomId)
          ?.find((entry) => entry.date === point.label);
        return inventoryDay
          ? Math.max(0, inventoryDay.effectiveCapacity - inventoryDay.blocked)
          : 0;
      };
      const weighted = rooms.reduce(
        (sum, room) =>
          sum +
          (nightlyPrice.get(`${point.label}|${room.id}`) ?? 0) *
            sellable(room.id),
        0,
      );
      const weight = rooms.reduce((sum, room) => sum + sellable(room.id), 0);
      return {
        date: point.label,
        capacity: point.sellableRoomNights,
        bookedNights: point.soldRoomNights,
        bookedValue: point.occupiedValue,
        effectiveNightlyPrice: weight ? weighted / weight : null,
      };
    });
    const historyEligible = rooms.every(
      (room) =>
        room.createdAt < day(historicalFrom) &&
        (hotels
          .find((hotel) => hotel.id === room.hotelId)
          ?.createdAt.getTime() ?? Infinity) < day(historicalFrom).getTime(),
    );
    const cancellationRate =
      historical.summary.bookingCount >= 20 &&
      historical.summary.cancellationPercent !== null
        ? historical.summary.cancellationPercent / 100
        : null;
    const occupancy = forecastOccupancy(
      (historyEligible ? historical.points : []).map((point) => ({
        date: point.label,
        capacity: point.sellableRoomNights,
        sold: point.soldRoomNights,
      })),
      futurePoints,
      cancellationRate,
    );
    const paymentRate =
      settled.length >= 20
        ? settled.filter((booking) => booking.payments.some(paid)).length /
          settled.length
        : null;
    const pendingCash = new Map<string, number>();
    for (const booking of candidates) {
      if (booking.payments.some(paid)) continue; // Already collected: never forecast a second collection.
      const key = dateOnly(booking.checkIn);
      pendingCash.set(
        key,
        (pendingCash.get(key) ?? 0) + booking.totalAmount.toNumber(),
      );
    }
    const points = occupancy.points.map((point) => ({
      ...point,
      cashForecast:
        paymentRate === null
          ? null
          : Math.round(
              (pendingCash.get(point.date) ?? 0) *
                paymentRate *
                (1 - (cancellationRate ?? 0)),
            ),
      cashForecastBasis: 'UNPAID_PAY_AT_HOTEL_BOOKINGS_CHECKIN_DATE',
    }));
    const snapshot = {
      version: VERSION,
      timeZone: query.timeZone,
      currency: 'VND',
      hotelIds: hotels.map((hotel) => hotel.id),
      scope: {
        hotelId: query.hotelId ?? null,
        hotelName: hotels.length === 1 ? hotels[0].name : null,
        roomId: query.roomId ?? null,
        dateFrom: period.dateFrom,
        dateTo: period.dateTo,
      },
      dataAsOf: new Date().toISOString(),
      status: occupancy.status,
      confidence: 'NOT_VALIDATED',
      interval: null,
      historicalValidDays: occupancy.validHistoricalDays,
      paymentSampleSize: settled.length,
      paymentCollectionRate: paymentRate,
      cancellationRate,
      summary: {
        bookedRoomNights: points.reduce((sum, p) => sum + p.bookedNights, 0),
        sellableRoomNights: points.reduce((sum, p) => sum + p.capacity, 0),
        forecastRoomNights: points.every((p) => p.forecastNights !== null)
          ? points.reduce((sum, p) => sum + (p.forecastNights ?? 0), 0)
          : null,
        occupancyPercent:
          points.every((p) => p.forecastNights !== null) &&
          points.some((p) => p.capacity > 0)
            ? (100 *
                points.reduce((sum, p) => sum + (p.forecastNights ?? 0), 0)) /
              points.reduce((sum, p) => sum + p.capacity, 0)
            : null,
        stayValue: points.every((p) => p.stayValue !== null)
          ? points.reduce((sum, p) => sum + (p.stayValue ?? 0), 0)
          : null,
        cashForecast:
          paymentRate === null
            ? null
            : points.reduce((sum, p) => sum + (p.cashForecast ?? 0), 0),
      },
      points,
      warnings: [
        'Dự báo chỉ để tham khảo, không phải khoản đã thu.',
        'Mẫu số phòng lịch sử theo trạng thái inventory hiện tại; chưa có snapshot inventory theo thời điểm.',
        ...(!historyEligible
          ? [
              'Khách sạn hoặc hạng phòng mới tạo trong 56 ngày: không dùng lịch sử cũ để dự báo.',
            ]
          : []),
        'Khoảng bất định và độ chính xác chưa được kiểm định bằng backtest tránh rò rỉ dữ liệu.',
        ...(paymentRate === null
          ? [
              'Chưa đủ 20 lượt lưu trú đã kết thúc để dự báo thời điểm thu tại khách sạn.',
            ]
          : []),
        ...(cancellationRate === null
          ? [
              'Chưa đủ 20 lượt đặt mới để hiệu chỉnh khả năng hủy của booking hiện có.',
            ]
          : []),
        'Dự báo tiền có thể thu chỉ gồm booking trả tại khách sạn chưa thu; không tính tiền từ booking sẽ phát sinh sau này.',
      ],
    };
    const saved = await this.prisma.ownerForecastResult.create({
      data: {
        ownerId,
        hotelId: query.hotelId ?? null,
        roomId: query.roomId ?? null,
        horizonStart: start,
        horizonEnd: day(period.dateTo),
        dataAsOf: new Date(snapshot.dataAsOf),
        expiresAt: new Date(Date.now() + 15 * 60_000),
        version: VERSION,
        result: snapshot,
      },
    });
    return {
      ...snapshot,
      id: saved.id,
      generatedAt: saved.generatedAt.toISOString(),
      expiresAt: saved.expiresAt.toISOString(),
    };
  }

  async actual(ownerId: string, id: string) {
    const result = await this.authorizedSnapshot(ownerId, id);
    const snapshot = result.result as {
      points: { date: string; forecastNights: number | null }[];
      scope: {
        hotelId: string | null;
        roomId: string | null;
        dateFrom: string;
        dateTo: string;
      };
    };
    const today = dashboardPeriod({
      dateFrom: snapshot.scope.dateFrom,
      dateTo: snapshot.scope.dateTo,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).today;
    if (snapshot.scope.dateTo >= today)
      return { forecastId: id, status: 'PERIOD_NOT_FINISHED', actual: null };
    const actual = await this.analytics.get(ownerId, {
      hotelId: snapshot.scope.hotelId ?? undefined,
      roomId: snapshot.scope.roomId ?? undefined,
      dateFrom: snapshot.scope.dateFrom,
      dateTo: snapshot.scope.dateTo,
      timeZone: 'Asia/Ho_Chi_Minh',
      granularity: 'DAY',
    });
    const byDate = new Map(actual.points.map((point) => [point.label, point]));
    const paired = snapshot.points.filter(
      (point) => point.forecastNights !== null && byDate.has(point.date),
    );
    const absoluteError = paired.reduce(
      (sum, point) =>
        sum +
        Math.abs(
          (point.forecastNights ?? 0) -
            (byDate.get(point.date)?.soldRoomNights ?? 0),
        ),
      0,
    );
    const actualRoomNights = paired.reduce(
      (sum, point) => sum + (byDate.get(point.date)?.soldRoomNights ?? 0),
      0,
    );
    return {
      forecastId: id,
      status: 'ACTUAL_AVAILABLE_UNVALIDATED_INVENTORY',
      actual: {
        occupancyPercent: actual.summary.occupancyPercent,
        soldRoomNights: actual.summary.soldRoomNights,
        sellableRoomNights: actual.summary.sellableRoomNights,
        collected: actual.summary.collected,
        refunded: actual.summary.refunded,
        netCollected: actual.summary.netCollected,
      },
      comparison: {
        roomNightMAE: paired.length ? absoluteError / paired.length : null,
        roomNightWAPE:
          actualRoomNights > 0
            ? (100 * absoluteError) / actualRoomNights
            : null,
        comparedDays: paired.length,
        status: 'PROVISIONAL_NOT_BACKTEST_VALIDATED',
      },
      warning:
        'Tiền thu theo ngày giao dịch không cùng nghĩa với giá trị lưu trú theo ngày ở. Inventory lịch sử có thể đã thay đổi.',
    };
  }

  private async authorizedSnapshot(ownerId: string, id: string) {
    const result = await this.prisma.ownerForecastResult.findFirst({
      where: { id, ownerId },
    });
    if (!result) throw new NotFoundException('Không tìm thấy dự báo.');
    const snapshot = result.result as {
      hotelIds: string[];
      scope: {
        hotelId: string | null;
        roomId: string | null;
        dateFrom: string;
        dateTo: string;
      };
    };
    const hotels = await this.scope(ownerId, {
      hotelId: snapshot.scope.hotelId ?? undefined,
      roomId: snapshot.scope.roomId ?? undefined,
    });
    if (
      JSON.stringify(hotels.map((hotel) => hotel.id)) !==
      JSON.stringify(snapshot.hotelIds)
    )
      throw new NotFoundException('Phạm vi quản lý khách sạn đã thay đổi.');
    return result;
  }

  async saved(ownerId: string, id: string) {
    const result = await this.authorizedSnapshot(ownerId, id);
    return {
      ...(result.result as Record<string, unknown>),
      id: result.id,
      generatedAt: result.generatedAt.toISOString(),
      expiresAt: result.expiresAt.toISOString(),
    };
  }

  async history(ownerId: string) {
    const hotels = await this.scope(ownerId, {});
    const allowed = new Set(hotels.map((hotel) => hotel.id));
    const records = await this.prisma.ownerForecastResult.findMany({
      where: { ownerId },
      orderBy: { generatedAt: 'desc' },
      take: 30,
    });
    return records
      .filter((record) => {
        const snapshot = record.result as { hotelIds: string[] };
        return snapshot.hotelIds.every((id) => allowed.has(id));
      })
      .slice(0, 10)
      .map((record) => ({
        id: record.id,
        generatedAt: record.generatedAt.toISOString(),
        dateFrom: dateOnly(record.horizonStart),
        dateTo: dateOnly(record.horizonEnd),
        hotelId: record.hotelId,
        roomId: record.roomId,
        version: record.version,
      }));
  }
}
