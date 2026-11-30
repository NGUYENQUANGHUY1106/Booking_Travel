import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import { OWNER_DASHBOARD_KEY, DASHBOARD_TIME_ZONE, calendarDate } from './model';

export type ForecastFilter = { hotelId?: string; roomId?: string; dateFrom: string; dateTo: string; timeZone: typeof DASHBOARD_TIME_ZONE };
export type ForecastPoint = {
  date: string; capacity: number; bookedNights: number; bookedValue: number;
  forecastNights: number | null; occupancyPercent: number | null;
  stayValue: number | null; cashForecast: number | null;
  lower: null; upper: null;
};
export type OwnerForecast = {
  id: string; generatedAt: string; dataAsOf: string; expiresAt: string;
  version: string; status: 'PRELIMINARY' | 'INSUFFICIENT_DATA';
  confidence: 'NOT_VALIDATED'; interval: null; currency: 'VND'; timeZone: string;
  scope: { hotelId: string | null; hotelName: string | null; roomId: string | null; dateFrom: string; dateTo: string };
  historicalValidDays: number; paymentSampleSize: number; paymentCollectionRate: number | null;
  cancellationRate: number | null;
  summary: { bookedRoomNights: number; sellableRoomNights: number; forecastRoomNights: number | null; occupancyPercent: number | null; stayValue: number | null; cashForecast: number | null };
  points: ForecastPoint[]; warnings: string[];
};
export type ForecastHistory = { id: string; generatedAt: string; dateFrom: string; dateTo: string; hotelId: string | null; roomId: string | null; version: string };
export type ForecastActual = { status: string; actual: null | { occupancyPercent: number | null; soldRoomNights: number; sellableRoomNights: number; collected: number; refunded: number; netCollected: number }; warning?: string };

function addDays(date: string, count: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}
export function forecastPeriod(days: 7 | 14 | 30) {
  const tomorrow = addDays(calendarDate(new Date()), 1);
  return { dateFrom: tomorrow, dateTo: addDays(tomorrow, days - 1), timeZone: 'Asia/Ho_Chi_Minh' as const };
}
export function useOwnerForecast(userId: string, sessionId: string, filter: ForecastFilter, enabled: boolean) {
  return useQuery({
    queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'forecast', filter.hotelId ?? 'all', filter.roomId ?? 'all', filter.dateFrom, filter.dateTo],
    queryFn: async ({ signal }) => (await apiClient.get<OwnerForecast>('/owner/forecast', { params: filter, signal })).data,
    enabled, staleTime: 15 * 60_000, refetchOnMount: 'always',
  });
}
