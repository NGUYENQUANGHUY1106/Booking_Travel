import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

type Query = {
  dateFrom?: string;
  dateTo?: string;
  granularity?: string;
  timezone?: string;
};
type CountRow = { day: string; count: bigint };
type BookingRow = CountRow & { status: string; value: string };
type MoneyRow = { day: string; amount: string };
type MoneyField =
  | 'bookingValue'
  | 'collectedAtProperty'
  | 'collectedOnline'
  | 'refunded'
  | 'netCollected';
type CountField = 'newUsers' | 'bookings' | 'cancelled' | 'expired';
type Bucket = {
  key: string;
  from: string;
  to: string;
  inProgress: boolean;
  newUsers: number;
  bookings: number;
  cancelled: number;
  expired: number;
  bookingValue: string;
  collectedAtProperty: string;
  collectedOnline: string;
  refunded: string;
  netCollected: string;
  cancellationRatePercent: number | null;
};
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const dayInZone = (date: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
const midnight = (day: string, timezone: string) =>
  new Date(`${day}T00:00:00${timezone === 'UTC' ? 'Z' : '+07:00'}`);
function addDays(day: string, amount: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function bucketKey(day: string, granularity: string) {
  if (granularity === 'MONTH') return day.slice(0, 7);
  if (granularity === 'WEEK') {
    const date = new Date(`${day}T00:00:00Z`);
    return addDays(day, -((date.getUTCDay() + 6) % 7));
  }
  return day;
}
const plus = (a: string, b: string) => new Prisma.Decimal(a).add(b).toString();

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async report(query: Query) {
    const timezone = query.timezone ?? 'Asia/Ho_Chi_Minh';
    const granularity = query.granularity ?? 'DAY';
    if (
      !['Asia/Ho_Chi_Minh', 'UTC'].includes(timezone) ||
      !['DAY', 'WEEK', 'MONTH'].includes(granularity)
    )
      throw new BadRequestException('Múi giờ hoặc độ hạt không hợp lệ.');
    const now = new Date();
    const dateTo = query.dateTo ?? addDays(dayInZone(now, timezone), 1);
    const dateFrom = query.dateFrom ?? addDays(dateTo, -30);
    for (const day of [dateFrom, dateTo])
      if (
        !DATE_PATTERN.test(day) ||
        Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ||
        new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day
      )
        throw new BadRequestException(
          'Ngày phải có định dạng YYYY-MM-DD hợp lệ.',
        );
    const days = Math.round(
      (Date.parse(`${dateTo}T00:00:00Z`) -
        Date.parse(`${dateFrom}T00:00:00Z`)) /
        86400000,
    );
    if (days < 1 || days > 366)
      throw new BadRequestException('Khoảng báo cáo phải từ 1 đến 366 ngày.');
    const from = midnight(dateFrom, timezone),
      to = midnight(dateTo, timezone);
    const [users, bookings, property, online, refunds, hotels] =
      await Promise.all([
        this.prisma.$queryRaw<
          CountRow[]
        >`SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS day, count(*)::bigint AS count FROM "User" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`,
        this.prisma.$queryRaw<
          BookingRow[]
        >`SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS day, status::text AS status, count(*)::bigint AS count, coalesce(sum(CASE WHEN status IN ('CONFIRMED','CHECKED_IN','COMPLETED') AND currency = 'VND' THEN "totalAmount" ELSE 0 END), 0)::text AS value FROM "Booking" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1, 2`,
        this.prisma.$queryRaw<
          MoneyRow[]
        >`SELECT to_char(date_trunc('day', "paidAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS day, coalesce(sum(amount), 0)::text AS amount FROM "Payment" WHERE method = 'PAY_AT_HOTEL' AND status IN ('PAID','PARTIALLY_REFUNDED','REFUNDED') AND "collectedById" IS NOT NULL AND currency = 'VND' AND "paidAt" >= ${from} AND "paidAt" < ${to} GROUP BY 1`,
        this.prisma.$queryRaw<
          MoneyRow[]
        >`SELECT to_char(date_trunc('day', "succeededAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS day, coalesce(sum(amount), 0)::text AS amount FROM "Payment" WHERE method IS NULL AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') AND "providerTxnId" IS NOT NULL AND currency = 'VND' AND "succeededAt" >= ${from} AND "succeededAt" < ${to} GROUP BY 1`,
        this.prisma.$queryRaw<
          MoneyRow[]
        >`SELECT to_char(date_trunc('day', "completedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS day, coalesce(sum(amount), 0)::text AS amount FROM "RefundRequest" WHERE status = 'COMPLETED' AND amount IS NOT NULL AND currency = 'VND' AND "completedAt" >= ${from} AND "completedAt" < ${to} GROUP BY 1`,
        this.prisma.hotel.groupBy({
          by: ['status', 'isVisible'],
          where: { deletedAt: null },
          _count: { id: true },
        }),
      ]);
    const buckets = new Map<string, Bucket>();
    for (let day = dateFrom; day < dateTo; day = addDays(day, 1)) {
      const key = bucketKey(day, granularity);
      if (!buckets.has(key))
        buckets.set(key, {
          key,
          from: day,
          to: addDays(day, 1),
          inProgress: false,
          newUsers: 0,
          bookings: 0,
          cancelled: 0,
          expired: 0,
          bookingValue: '0',
          collectedAtProperty: '0',
          collectedOnline: '0',
          refunded: '0',
          netCollected: '0',
          cancellationRatePercent: null,
        });
      else buckets.get(key)!.to = addDays(day, 1);
    }
    for (const row of users) {
      const bucket = buckets.get(bucketKey(row.day, granularity));
      if (bucket) bucket.newUsers += Number(row.count);
    }
    for (const row of bookings) {
      const bucket = buckets.get(bucketKey(row.day, granularity));
      if (!bucket) continue;
      bucket.bookings += Number(row.count);
      if (['CANCELLED', 'REFUND_PENDING', 'REFUNDED'].includes(row.status))
        bucket.cancelled += Number(row.count);
      if (row.status === 'EXPIRED') bucket.expired += Number(row.count);
      bucket.bookingValue = plus(bucket.bookingValue, row.value);
    }
    const addMoney = (rows: MoneyRow[], field: MoneyField) => {
      for (const row of rows) {
        const bucket = buckets.get(bucketKey(row.day, granularity));
        if (bucket) bucket[field] = plus(bucket[field], row.amount);
      }
    };
    addMoney(property, 'collectedAtProperty');
    addMoney(online, 'collectedOnline');
    addMoney(refunds, 'refunded');
    const series = [...buckets.values()].map((bucket) => ({
      ...bucket,
      inProgress:
        midnight(bucket.from, timezone) <= now &&
        midnight(bucket.to, timezone) > now,
      netCollected: new Prisma.Decimal(bucket.collectedAtProperty)
        .add(bucket.collectedOnline)
        .sub(bucket.refunded)
        .toString(),
      cancellationRatePercent: bucket.bookings
        ? Math.round((bucket.cancelled / bucket.bookings) * 10000) / 100
        : null,
    }));
    const sumCount = (key: CountField) =>
      series.reduce((n, row) => n + row[key], 0);
    const sumMoney = (key: MoneyField) =>
      series.reduce((n, row) => plus(n, row[key]), '0');
    const hotelCount = (status: string, visible?: boolean) =>
      hotels
        .filter(
          (row) =>
            row.status === status &&
            (visible === undefined || row.isVisible === visible),
        )
        .reduce((n, row) => n + row._count.id, 0);
    const totalBookings = sumCount('bookings');
    return {
      generatedAt: now,
      dataAsOf: now,
      dateFrom,
      dateTo,
      from,
      to,
      timezone,
      granularity,
      currency: 'VND',
      definitions: {
        newUsers:
          'User.createdAt trong [from,to); mỗi tài khoản một lần, gồm tài khoản thử/khóa vì chưa có cờ test/xóa.',
        activeUsers: 'Chưa có event hoạt động đáng tin cậy.',
        activeHotels:
          'Snapshot hiện tại: APPROVED, isVisible=true, deletedAt=null; không suy ngược lịch sử.',
        bookings:
          'Booking.createdAt trong [from,to), mỗi booking một lần; trạng thái là trạng thái hiện tại của cohort.',
        cancellationRate:
          'CANCELLED/REFUND_PENDING/REFUNDED trong cohort tạo kỳ này chia tổng booking cùng cohort; EXPIRED riêng.',
        bookingValue:
          'Booking.totalAmount VND của cohort CONFIRMED/CHECKED_IN/COMPLETED; không phải tiền đã thu.',
        collectedAtProperty:
          'Payment VND PAY_AT_HOTEL có Owner xác nhận, paidAt trong kỳ, trạng thái PAID/PARTIALLY_REFUNDED/REFUNDED.',
        collectedOnline:
          'Payment VND có providerTxnId, method null, succeededAt trong kỳ, trạng thái SUCCESS/PARTIALLY_REFUNDED/REFUNDED.',
        refunded:
          'RefundRequest VND COMPLETED theo completedAt; chờ/failed không trừ.',
        netCollected:
          'Tiền thực thu tại khách sạn + online đã xác thực - refund hoàn tất; không phải lợi nhuận nền tảng.',
        search:
          'HotelSearchHistory chỉ giữ truy vấn gần nhất theo fingerprint, không phải event từng lượt; chưa có dữ liệu đáng tin cậy.',
      },
      totals: {
        newUsers: sumCount('newUsers'),
        activeUsers: null,
        activeHotels: hotelCount('APPROVED', true),
        pendingHotels: hotelCount('PENDING'),
        hiddenApprovedHotels: hotelCount('APPROVED', false),
        suspendedHotels: hotelCount('SUSPENDED'),
        bookings: totalBookings,
        cancelled: sumCount('cancelled'),
        expired: sumCount('expired'),
        cancellationRatePercent: totalBookings
          ? Math.round((sumCount('cancelled') / totalBookings) * 10000) / 100
          : null,
        bookingValue: sumMoney('bookingValue'),
        collectedAtProperty: sumMoney('collectedAtProperty'),
        collectedOnline: sumMoney('collectedOnline'),
        grossCollected: plus(
          sumMoney('collectedAtProperty'),
          sumMoney('collectedOnline'),
        ),
        refunded: sumMoney('refunded'),
        netCollected: sumMoney('netCollected'),
        searchEvents: null,
        platformRevenue: null,
      },
      series,
    };
  }
}
