import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { BookingQuoteToken } from '../bookings/booking-quote-token';
import {
  inventoryDate,
  publicStayDates,
  todayInVietnam,
} from '../rooms/inventory';
import { AssistantProvider } from './assistant-provider';

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 730;
const MIN_NIGHTS = 8;
const MIN_BOOKINGS = 5;
const EXPLANATIONS = {
  LOWER: [
    'Giá mỗi đêm thấp hơn khoảng thường thấy trong lịch sử của hạng phòng này.',
    'So với các đêm tương đương trước đây, giá hiện tại thấp hơn mức thường thấy.',
  ],
  TYPICAL: [
    'Giá mỗi đêm nằm trong khoảng thường thấy của hạng phòng này.',
    'Giá hiện tại tương đương với khoảng giá của các đêm tương đương trước đây.',
  ],
  HIGHER: [
    'Giá mỗi đêm cao hơn khoảng thường thấy trong lịch sử của hạng phòng này.',
    'So với các đêm tương đương trước đây, giá hiện tại cao hơn mức thường thấy.',
  ],
} as const;

type HistoricalStay = {
  id: string;
  checkIn: Date;
  checkOut: Date;
  nightlyRatesSnapshot: Prisma.JsonValue;
};

function quantile(sorted: number[], fraction: number) {
  const index = (sorted.length - 1) * fraction;
  const start = Math.floor(index);
  return (
    sorted[start] + (sorted[Math.ceil(index)] - sorted[start]) * (index - start)
  );
}

function weekend(date: Date) {
  return date.getUTCDay() === 0 || date.getUTCDay() === 6;
}

function historicalNights(stays: HistoricalStay[], from: Date, before: Date) {
  const nights = new Map<string, Map<string, number>>();
  for (const stay of stays) {
    const snapshot = stay.nightlyRatesSnapshot;
    if (!Array.isArray(snapshot)) continue;
    for (const night of snapshot) {
      if (
        !night ||
        typeof night !== 'object' ||
        Array.isArray(night) ||
        typeof night.date !== 'string'
      )
        continue;
      const date = new Date(night.date);
      const price = typeof night.price === 'string' ? Number(night.price) : NaN;
      if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== night.date ||
        date < from ||
        date >= before ||
        date < stay.checkIn ||
        date >= stay.checkOut ||
        !Number.isFinite(price) ||
        price <= 0
      )
        continue;
      const prices = nights.get(night.date) ?? new Map<string, number>();
      prices.set(stay.id, price);
      nights.set(night.date, prices);
    }
  }
  return [...nights].map(([date, prices]) => ({
    date: new Date(date),
    price: quantile(
      [...prices.values()].sort((a, b) => a - b),
      0.5,
    ),
    bookingIds: [...prices.keys()],
  }));
}

function comparison(history: ReturnType<typeof historicalNights>, night: Date) {
  const sameDayType = history.filter(
    ({ date }) => weekend(date) === weekend(night),
  );
  const seasonal = sameDayType.filter(({ date }) => {
    const distance = Math.abs(date.getUTCMonth() - night.getUTCMonth());
    return Math.min(distance, 12 - distance) <= 1;
  });
  const enough = (sample: typeof history) =>
    sample.length >= MIN_NIGHTS &&
    new Set(sample.flatMap(({ bookingIds }) => bookingIds)).size >=
      MIN_BOOKINGS;
  const hasSeason = enough(seasonal);
  const sample = hasSeason ? seasonal : sameDayType;
  if (!hasSeason && !enough(sample)) return null;
  const prices = sample.map(({ price }) => price).sort((a, b) => a - b);
  return {
    lower: quantile(prices, 0.25),
    median: quantile(prices, 0.5),
    upper: quantile(prices, 0.75),
    sampleNights: sample.length,
    seasonal: hasSeason,
    highConfidence:
      hasSeason &&
      sample.length >= 24 &&
      new Set(sample.flatMap(({ bookingIds }) => bookingIds)).size >= 10,
  };
}

@Injectable()
export class PriceInsightService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quotes: BookingQuoteToken,
    private readonly provider: AssistantProvider,
  ) {}

  async get(token: string, user: AuthenticatedUser) {
    const quote = this.quotes.verify(token);
    if (quote.userId !== user.id || quote.sessionId !== user.sessionId)
      throw new ForbiddenException(
        'Báo giá không thuộc phiên đăng nhập hiện tại.',
      );

    const room = await this.prisma.room.findFirst({
      where: {
        id: quote.roomId,
        hotelId: quote.hotelId,
        deletedAt: null,
        status: 'ACTIVE',
        hotel: { deletedAt: null, status: 'APPROVED', isVisible: true },
      },
      select: { id: true },
    });
    if (!room) throw new NotFoundException('Hạng phòng không còn mở bán.');

    const nights = publicStayDates(quote.checkIn, quote.checkOut);
    const today = inventoryDate(todayInVietnam());
    const from = new Date(today.getTime() - HISTORY_DAYS * DAY_MS);
    const stays = await this.prisma.booking.findMany({
      where: {
        roomId: room.id,
        hotelId: quote.hotelId,
        currency: quote.currency,
        status: 'COMPLETED',
        checkOut: { gt: from, lte: today },
        nightlyRatesSnapshot: { not: Prisma.AnyNull },
      },
      orderBy: [{ checkOut: 'desc' }, { id: 'desc' }],
      take: 250,
      select: {
        id: true,
        checkIn: true,
        checkOut: true,
        nightlyRatesSnapshot: true,
      },
    });
    const history = historicalNights(stays, from, today);
    const groups = new Map<string, ReturnType<typeof comparison>>();
    const comparable = nights.map((night) => {
      const key = `${night.getUTCMonth()}:${weekend(night)}`;
      if (!groups.has(key)) groups.set(key, comparison(history, night));
      return groups.get(key) ?? null;
    });
    const gross = Number(
      quote.voucher?.baseAmount ??
        quote.ownerPromotion?.baseAmount ??
        quote.totalAmount,
    );
    const current = gross / (nights.length * quote.roomCount);
    const base = {
      currency: quote.currency,
      currentNightly: current.toFixed(2),
    };
    if (comparable.some((group) => group === null)) {
      return {
        ...base,
        status: 'INSUFFICIENT_HISTORY' as const,
        confidence: 'LOW' as const,
        explanation: 'Chưa đủ dữ liệu lịch sử của hạng phòng để so sánh giá.',
      };
    }
    const samples = comparable.filter((group) => group !== null);
    const average = (key: 'lower' | 'median' | 'upper') =>
      samples.reduce((sum, sample) => sum + sample[key], 0) / samples.length;
    const lower = average('lower');
    const median = average('median');
    const upper = average('upper');
    const label =
      current < lower * 0.99
        ? 'LOWER'
        : current > upper * 1.01
          ? 'HIGHER'
          : 'TYPICAL';
    return {
      ...base,
      status: 'READY' as const,
      label,
      confidence: samples.every((sample) => sample.highConfidence)
        ? ('HIGH' as const)
        : ('MEDIUM' as const),
      comparison: samples.every((sample) => sample.seasonal)
        ? ('SEASONAL' as const)
        : ('DAY_TYPE' as const),
      baselineNightly: median.toFixed(2),
      typicalRange: { lower: lower.toFixed(2), upper: upper.toFixed(2) },
      sampleNights: Math.min(...samples.map((sample) => sample.sampleNights)),
      explanation: await this.explain(label),
    };
  }

  private async explain(label: keyof typeof EXPLANATIONS) {
    const [fallback, alternative] = EXPLANATIONS[label];
    if (!this.provider.configured()) return fallback;
    try {
      const { answer } = await this.provider.complete({
        message:
          'Chọn đúng một trong hai câu được phép. Chỉ trả câu nguyên văn.',
        draftAnswer: fallback,
        history: [],
        groundedFacts: [fallback, alternative],
      });
      if (answer === alternative) return alternative;
    } catch {
      // Provider availability does not affect the comparison.
    }
    return fallback;
  }
}
