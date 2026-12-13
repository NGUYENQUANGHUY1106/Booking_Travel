import { color, space, typography } from "@/theme";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { bookingErrorMessage } from "./booking-api";
import { dateLabel } from "./data";
import { Button, Card, Chip, Field, T } from "./ui";
import { weatherLabel } from "./TripWeatherCard";

const INTERESTS = [
  { id: "", label: "Tất cả" },
  { id: "ATTRACTION", label: "Tham quan" },
  { id: "BEACH", label: "Bãi biển" },
  { id: "FOOD", label: "Ăn uống" },
  { id: "SHOPPING", label: "Mua sắm" },
];

type Plan = {
  hotelName: string;
  checkIn: string;
  checkOut: string;
  generatedBy: "GEMINI" | "BASIC";
  attribution?: { text: string };
  weatherSource?: string;
  warnings: string[];
  budgetVnd: number | null;
  slots: {
    date: string;
    time: "AM" | "PM";
    place: { id: string; name: string; distanceMeters: number } | null;
    weather: { code: number; rainProbability: number | null } | null;
  }[];
};

export function TravelPlannerCard({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  const [interest, setInterest] = useState("");
  const [budget, setBudget] = useState("");
  const busy = useRef(false);
  const plan = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<Plan>(`/ai/travel-planner/${bookingId}`, {
          interest: interest || undefined,
          budgetVnd: budget.trim() ? Number(budget) : undefined,
        })
      ).data,
    onSettled: () => {
      busy.current = false;
    },
  });
  const invalidBudget = Boolean(
    budget.trim() &&
    (!/^\d+$/.test(budget.trim()) ||
      Number(budget) < 1 ||
      Number(budget) > 100_000_000),
  );
  const result = plan.data;
  const dates = [...new Set(result?.slots.map((slot) => slot.date))];

  return (
    <Card style={{ borderWidth: 1, borderColor: color.border }}>
      <T accessibilityRole="header" style={{ ...typography.heading, fontFamily: typography.family.display }}>Lịch trình chuyến đi</T>
      {!open ? (
        <Button
          secondary
          label="Lập lịch trình"
          onPress={() => setOpen(true)}
        />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {INTERESTS.map((item) => (
              <Chip
                key={item.id}
                label={item.label}
                selected={item.id === interest}
                onPress={() => setInterest(item.id)}
              />
            ))}
          </View>
          <Field
            label="Ngân sách dự kiến (VND, tùy chọn)"
            value={budget}
            onChangeText={setBudget}
            keyboardType="numeric"
            maxLength={9}
            error={
              invalidBudget ? "Nhập từ 1 đến 100.000.000 đồng." : undefined
            }
          />
          <Button
            label={
              plan.isPending
                ? "Đang lập lịch trình…"
                : result
                  ? "Tạo lại lịch trình"
                  : "Tạo lịch trình"
            }
            disabled={plan.isPending || invalidBudget}
            onPress={() => {
              if (busy.current) return;
              busy.current = true;
              plan.mutate();
            }}
          />
          {plan.isError ? (
            <T accessibilityRole="alert" style={{ color: color.danger }}>{bookingErrorMessage(plan.error)}</T>
          ) : null}
          {result ? (
            <>
              <T weight="semibold">
                {result.hotelName} · {dateLabel(result.checkIn)} –{" "}
                {dateLabel(result.checkOut)}
              </T>
              <T style={{ ...typography.caption, color: color.ai }}>
                Nguồn lịch trình · {result.generatedBy === "GEMINI"
                  ? "Gợi ý từ Gemini"
                  : "Lịch trình cơ bản"}{" "}
                · Giờ địa phương
              </T>
              {result.budgetVnd ? (
                <T>
                  Ngân sách tham khảo{" "}
                  {new Intl.NumberFormat("vi-VN", {
                    style: "currency",
                    currency: "VND",
                  }).format(result.budgetVnd)}
                </T>
              ) : null}
              {dates.map((date) => {
                const slots = result.slots.filter((slot) => slot.date === date);
                const weather = slots[0]?.weather;
                return (
                  <View key={date} style={{ gap: space.xs, paddingVertical: space.sm, paddingLeft: space.md, borderLeftWidth: 2, borderLeftColor: color.accent }}>
                    <T weight="semibold">
                      {dateLabel(date)}
                      {weather ? ` · ${weatherLabel(weather.code)}` : ""}
                    </T>
                    {slots.map((slot) => (
                      <T key={slot.time}>
                        {slot.time === "AM" ? "Buổi sáng" : "Buổi chiều"} ·{" "}
                        {slot.place
                          ? `${slot.place.name} · cách khách sạn ${(slot.place.distanceMeters / 1000).toFixed(1)} km`
                          : "Nghỉ ngơi hoặc tự do khám phá gần khách sạn"}
                      </T>
                    ))}
                  </View>
                );
              })}
              {result.attribution ? <T>{result.attribution.text}</T> : null}
              {result.weatherSource ? (
                <T>Thời tiết từ {result.weatherSource}</T>
              ) : null}
              {result.warnings.map((warning) => (
                <T key={warning}>{warning}</T>
              ))}
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}
