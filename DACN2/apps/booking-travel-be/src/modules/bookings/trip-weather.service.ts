import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { todayInVietnam } from '../rooms/inventory';

const FORECAST_DAYS = 7;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 256;
const SOURCE = 'Open-Meteo';
const TIMEZONE = 'Asia/Ho_Chi_Minh';

type Forecast = {
  updatedAt: string;
  days: {
    date: string;
    minC: number;
    maxC: number;
    rainProbability: number | null;
    code: number;
  }[];
};

type ProviderForecast = {
  daily?: {
    time: string[];
    temperature_2m_min: (number | null)[];
    temperature_2m_max: (number | null)[];
    precipitation_probability_max: (number | null)[];
    weather_code: (number | null)[];
  };
};

@Injectable()
export class TripWeatherService {
  private readonly cache = new Map<string, Forecast>();
  private readonly pending = new Map<string, Promise<Forecast>>();

  constructor(private readonly prisma: PrismaService) {}

  async forBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      select: {
        status: true,
        checkIn: true,
        checkOut: true,
        hotel: { select: { latitude: true, longitude: true } },
      },
    });

    if (!booking) throw new NotFoundException('Không tìm thấy đặt phòng.');

    const from = booking.checkIn.toISOString().slice(0, 10);
    const to = booking.checkOut.toISOString().slice(0, 10);
    const today = todayInVietnam();
    const lastDay = new Date(
      Date.parse(today) + (FORECAST_DAYS - 1) * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);
    const empty = {
      source: SOURCE,
      updatedAt: null,
      days: [],
      timezone: TIMEZONE,
    };

    if (booking.status !== 'CONFIRMED' && booking.status !== 'CHECKED_IN')
      return { ...empty, status: 'NOT_ELIGIBLE' as const };

    const { latitude, longitude } = booking.hotel;
    if (latitude === null || longitude === null)
      return { ...empty, status: 'NO_LOCATION' as const };

    if (to < today || from > lastDay)
      return { ...empty, status: 'OUT_OF_RANGE' as const };

    try {
      const forecast = await this.forecast(
        Number(latitude),
        Number(longitude),
        today,
      );
      const days = forecast.days.filter(
        (day) => day.date >= from && day.date <= to,
      );
      const expectedDays = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;

      return {
        source: SOURCE,
        timezone: TIMEZONE,
        updatedAt: forecast.updatedAt,
        days,
        status:
          days.length === expectedDays
            ? ('AVAILABLE' as const)
            : days.length
              ? ('PARTIAL' as const)
              : ('UNAVAILABLE' as const),
      };
    } catch {
      return { ...empty, status: 'UNAVAILABLE' as const };
    }
  }

  private async forecast(latitude: number, longitude: number, today: string) {
    const key = [latitude, longitude, today].join(':');
    const cached = this.cache.get(key);
    if (cached && Date.now() - Date.parse(cached.updatedAt) < CACHE_TTL_MS)
      return cached;

    const active = this.pending.get(key);
    if (active) return active;

    const request = this.fetchForecast(latitude, longitude);
    this.pending.set(key, request);

    try {
      const value = await request;
      this.cache.delete(key);
      this.cache.set(key, value);
      if (this.cache.size > CACHE_MAX_ENTRIES) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      return value;
    } finally {
      this.pending.delete(key);
    }
  }

  private async fetchForecast(
    latitude: number,
    longitude: number,
  ): Promise<Forecast> {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      timezone: TIMEZONE,
      forecast_days: String(FORECAST_DAYS),
      daily:
        'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max',
    }).toString();

    const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw new Error('WEATHER_PROVIDER_UNAVAILABLE');
    const { daily } = (await response.json()) as ProviderForecast;

    const days =
      daily?.time.flatMap((date, index) => {
        const minC = daily.temperature_2m_min?.[index];
        const maxC = daily.temperature_2m_max?.[index];
        const code = daily.weather_code?.[index];
        const rain = daily.precipitation_probability_max?.[index];

        if (
          typeof minC !== 'number' ||
          typeof maxC !== 'number' ||
          typeof code !== 'number'
        )
          return [];
        return [
          {
            date,
            minC,
            maxC,
            code,
            rainProbability: typeof rain === 'number' ? rain : null,
          },
        ];
      }) ?? [];

    if (!days.length) throw new Error('WEATHER_PROVIDER_EMPTY');
    return { updatedAt: new Date().toISOString(), days };
  }
}
