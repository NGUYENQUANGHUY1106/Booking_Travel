import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/services/api-client";
import { Card, Button, T } from "./ui";
import { colors } from "./theme";
import { dateLabel } from "./data";

type TripWeather = {
  status:
    | "AVAILABLE"
    | "PARTIAL"
    | "NO_LOCATION"
    | "OUT_OF_RANGE"
    | "UNAVAILABLE"
    | "NOT_ELIGIBLE";
  source: string;
  updatedAt: string | null;
  timezone: string;
  days: {
    date: string;
    minC: number;
    maxC: number;
    rainProbability: number | null;
    code: number;
  }[];
};

export function weatherLabel(code: number) {
  if (code === 0) return "Trời quang";
  if (code <= 3) return "Có mây";
  if (code === 45 || code === 48) return "Sương mù";
  if (code >= 95) return "Có thể có dông";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Tuyết";
  if (code >= 51 && code <= 82) return "Có thể có mưa";
  return "Chưa rõ điều kiện";
}

export function TripWeatherCard({
  bookingId,
  userId,
}: {
  bookingId: string;
  userId: string;
}) {
  const weather = useQuery({
    queryKey: ["trip-weather", userId, bookingId],
    queryFn: async () =>
      (await apiClient.get<TripWeather>(`/bookings/${bookingId}/weather`)).data,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const forecast = weather.data;
  const canRetry = weather.isError || forecast?.status === "UNAVAILABLE";

  return (
    <Card>
      <T weight="semibold">Thời tiết chuyến đi</T>
      {weather.isPending ? <T>Đang tải dự báo…</T> : null}
      {canRetry ? (
        <>
          <T>Chưa tải được dự báo. Bạn có thể thử lại sau.</T>
          <Button
            secondary
            compact
            label="Thử lại"
            disabled={weather.isFetching}
            onPress={() => void weather.refetch()}
          />
        </>
      ) : null}
      {forecast?.status === "NO_LOCATION" ? (
        <T>Khách sạn chưa có vị trí để tra dự báo.</T>
      ) : null}
      {forecast?.status === "OUT_OF_RANGE" ? (
        <T>Các ngày lưu trú đang nằm ngoài phạm vi dự báo.</T>
      ) : null}
      {forecast?.status === "PARTIAL" ? (
        <T>Hiện chỉ có dự báo cho một phần chuyến đi.</T>
      ) : null}
      {forecast?.days.map((day) => (
        <T key={day.date}>
          {dateLabel(day.date)} · {weatherLabel(day.code)} · {day.minC}–
          {day.maxC} °C
          {day.rainProbability === null ? "" : ` · Mưa ${day.rainProbability}%`}
        </T>
      ))}
      {forecast?.updatedAt ? (
        <T style={{ color: colors.muted }}>
          Nguồn {forecast.source} · Cập nhật{" "}
          {new Date(forecast.updatedAt).toLocaleString("vi-VN", {
            timeZone: forecast.timezone,
          })}
        </T>
      ) : null}
    </Card>
  );
}
