import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, Text, View } from "react-native";
import { color, radius, semantic, space, typography } from "@/theme";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { apiClient } from "@/services/api-client";
import { useTravelerStore } from "@/features/traveler/store";
import { InfoCard, OwnerButton, OwnerScaffold } from "../components/owner-ui";
import { pricingKey } from "../hotels/pricing-api";

type Night = {
  date: string;
  currentPrice: string;
  suggestedPrice: string | null;
  source: string;
  confirmedRooms: number;
  sellableRooms: number;
  occupancyPercent: number | null;
  confidence: "LOW" | "MEDIUM";
  reasons: string[];
  warnings: string[];
  canApply: boolean;
};
type Suggestion = {
  id: string;
  status: string;
  generatedAt: string;
  expiresAt: string;
  stale?: boolean;
  nights: Night[];
  currency: string;
};
const money = (value: string | number) =>
  `${Number(value).toLocaleString("vi-VN")} ₫`;
const errorMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string") return message;
    if (Array.isArray(message) && message.every((item) => typeof item === "string"))
      return message.join(" ");
  }
  return "Không kết nối được máy chủ. Hãy thử lại.";
};

export function OwnerPricingAiScreen() {
  const { hotelId, roomId, startDate, endDateExclusive, returnTo } =
    useLocalSearchParams<{
      hotelId?: string;
      roomId?: string;
      startDate?: string;
      endDateExclusive?: string;
      returnTo?: string;
    }>();
  const session = useTravelerStore((state) => state.session);
  const queryClient = useQueryClient();
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const requestId = useRef("");
  const path =
    hotelId && roomId
      ? `/owner/hotels/${hotelId}/rooms/${roomId}/pricing/suggestions`
      : "";
  const validOwner = session?.mode === "api" && session.role === "HOTEL_OWNER";
  const usable =
    suggestion?.nights.length &&
    suggestion.nights.every((night) => night.canApply && night.suggestedPrice);
  const oldTotal =
    suggestion?.nights.reduce(
      (sum, night) => sum + Number(night.currentPrice),
      0,
    ) ?? 0;
  const newTotal =
    suggestion?.nights.reduce(
      (sum, night) => sum + Number(night.suggestedPrice ?? night.currentPrice),
      0,
    ) ?? 0;

  const refreshPriceViews = async () => {
    const prefixes = [
      "owner-rooms",
      "public-hotel",
      "public-hotel-discovery",
      "hotel-stay-search",
      "public-rooms",
      "public-room",
      "public-room-pricing",
      "public-room-availability",
      "booking-quote",
    ];
    await Promise.all([
      ...(validOwner
        ? [queryClient.invalidateQueries({ queryKey: pricingKey(session.userId, hotelId!, roomId!) })]
        : []),
      ...prefixes.map((prefix) =>
        queryClient.invalidateQueries({ queryKey: [prefix] }),
      ),
    ]);
  };

  const generate = async () => {
    if (!validOwner || !path || !startDate || !endDateExclusive || busy) return;
    setBusy(true);
    setError("");
    setSuggestion(null);
    setConfirm(false);
    setSuccess(false);
    try {
      requestId.current = `owner-price-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setSuggestion(
        (
          await apiClient.post<Suggestion>(path, {
            startDate,
            endDateExclusive,
          })
        ).data,
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  const openConfirm = async () => {
    if (!suggestion || busy) return;
    setBusy(true);
    setError("");
    try {
      const fresh = (
        await apiClient.get<Suggestion>(`${path}/${suggestion.id}`)
      ).data;
      setSuggestion(fresh);
      if (fresh.stale)
        setError("Gợi ý đã hết hạn hoặc giá đã đổi. Hãy tạo gợi ý mới.");
      else setConfirm(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  const dismiss = async () => {
    if (!suggestion || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiClient.post(`${path}/${suggestion.id}/dismiss`);
      setSuggestion(null);
      setConfirm(false);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!suggestion || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiClient.post(`${path}/${suggestion.id}/apply`, {
        nights: suggestion.nights.map((night) => ({
          date: night.date,
          price: night.suggestedPrice,
        })),
        requestId: requestId.current,
      });
      setConfirm(false);
      setSuccess(true);
      await refreshPriceViews();
    } catch (cause) {
      try {
        const current = (
          await apiClient.get<Suggestion>(`${path}/${suggestion.id}`)
        ).data;
        if (current.status === "APPLIED") {
          setSuggestion(current);
          setConfirm(false);
          setSuccess(true);
          await refreshPriceViews();
          return;
        }
      } catch {
        // The original error is shown when a status check is unavailable.
      }
      setError(errorMessage(cause));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  const back = () =>
    router.push({
      pathname: returnTo === "availability" ? "/hotel-owner/availability" : "/hotel-owner/pricing",
      params: {
        hotelId,
        roomId,
        date: startDate,
        endDate: endDateExclusive
          ? new Date(Date.parse(`${endDateExclusive}T00:00:00Z`) - 86_400_000)
              .toISOString()
              .slice(0, 10)
          : undefined,
      },
    } as never);

  return (
    <OwnerScaffold
      title={confirm ? "Xác nhận giá đề xuất" : "Gợi ý giá phòng"}
      testID="OWN-UI-18"
    >
      {!validOwner ? (
        <InfoCard>
          <Text>Cần đăng nhập tài khoản Chủ khách sạn.</Text>
        </InfoCard>
      ) : null}
      {!hotelId || !roomId || !startDate || !endDateExclusive ? (
        <InfoCard>
          <Text>Chọn hạng phòng và ngày trên Lịch giá phòng trước.</Text>
        </InfoCard>
      ) : null}
      {validOwner &&
      path &&
      startDate &&
      endDateExclusive &&
      !suggestion &&
      !busy ? (
        <InfoCard>
          <Text>
            Khoảng đêm {startDate} đến trước {endDateExclusive}. Gợi ý dựa trên
            giá hiệu lực và booking đã xác nhận; không dự đoán doanh thu.
          </Text>
          <OwnerButton label="Xem gợi ý giá" onPress={() => void generate()} />
        </InfoCard>
      ) : null}
      {busy ? (
        <ActivityIndicator accessibilityLabel="Đang xử lý gợi ý giá" />
      ) : null}
      {error ? (
        <InfoCard>
          <Text accessibilityRole="alert" style={{ color: color.danger }}>{error}</Text>
          {validOwner && path ? <OwnerButton label="Tạo gợi ý mới" secondary onPress={() => void generate()} /> : null}
        </InfoCard>
      ) : null}
      {suggestion && !confirm && !success ? (
        <>
          <InfoCard>
            <Text style={styles.source}>Nguồn gợi ý · Quy tắc theo tỷ lệ lấp đầy</Text>
            <Text>
              Tính lúc{" "}
              {new Date(suggestion.generatedAt).toLocaleString("vi-VN")} · hết hạn{" "}
              {new Date(suggestion.expiresAt).toLocaleString("vi-VN")}
            </Text>
            <Text>
              Độ tin cậy thấp vì chưa có so sánh xu hướng đặt phòng, ADR và kiểm
              chứng dự báo; không có ước tính doanh thu.
            </Text>
          </InfoCard>
          {suggestion.nights.map((night) => (
            <InfoCard key={night.date}>
              <Text accessibilityRole="header" style={styles.source}>{night.date}</Text>
              <View style={styles.prices}>
                <Text style={styles.price}>Giá hiện tại · {money(night.currentPrice)}</Text>
                <Text style={styles.price}>Giá gợi ý · {night.suggestedPrice ? money(night.suggestedPrice) : "Chưa có"}</Text>
              </View>
              {night.suggestedPrice ? <Text>Chênh lệch: {money(Number(night.suggestedPrice) - Number(night.currentPrice))} / đêm</Text> : null}
              <Text>
                Booking xác nhận: {night.confirmedRooms}/{night.sellableRooms}{" "}
                phòng có thể bán. Độ tin cậy:{" "}
                {night.confidence === "LOW" ? "Thấp" : "Trung bình"}.
              </Text>
              {night.reasons.map((reason) => (
                <Text key={reason}>{reason}</Text>
              ))}
              {night.warnings.map((warning) => (
                <Text key={warning} style={{ color: color.warning }}>
                  {warning}
                </Text>
              ))}
            </InfoCard>
          ))}
          <OwnerButton
            label="Xem trước và xác nhận áp dụng"
            disabled={!usable || busy || suggestion.stale}
            onPress={() => void openConfirm()}
          />
          <OwnerButton
            label="Tạo gợi ý mới"
            secondary
            onPress={() => void generate()}
          />
          <OwnerButton label="Bỏ qua gợi ý" secondary disabled={suggestion.stale} onPress={() => void dismiss()} />
        </>
      ) : null}
      {suggestion && confirm ? (
        <InfoCard>
          <Text style={{ fontFamily: typography.family.semibold, color: color.primary }}>
            Giá của {suggestion.nights.length} đêm
          </Text>
          {suggestion.nights.map((night) => (
            <Text key={night.date}>
              {night.date}: {money(night.currentPrice)} →{" "}
              {money(night.suggestedPrice!)}
            </Text>
          ))}
          <Text>
            Tổng trước: {money(oldTotal)} · Tổng sau: {money(newTotal)} · Chênh
            lệch: {money(newTotal - oldTotal)}. Đây là tổng giá một phòng trong
            kỳ, không phải dự báo doanh thu.
          </Text>
          <OwnerButton
            label="Xác nhận áp dụng giá"
            disabled={busy}
            onPress={() => void apply()}
          />
          <OwnerButton
            label="Hủy"
            secondary
            onPress={() => setConfirm(false)}
          />
        </InfoCard>
      ) : null}
      {success ? (
        <InfoCard>
          <Text>
            Đã áp dụng giá. Lịch giá phòng và báo giá mới sẽ dùng giá hiệu lực
            mới; booking cũ giữ giá đã chốt.
          </Text>
        </InfoCard>
      ) : null}
      <OwnerButton label={returnTo === "availability" ? "Về lịch phòng trống" : "Về lịch giá phòng"} secondary onPress={back} />
    </OwnerScaffold>
  );
}

const styles = StyleSheet.create({
  source: { ...typography.label, fontFamily: typography.family.semibold, color: color.primary },
  prices: { flexDirection: "row", flexWrap: "wrap", gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: semantic.ai.surface },
  price: { ...typography.label, fontFamily: typography.family.semibold, color: color.ai, fontVariant: ["tabular-nums"], flexShrink: 1 },
});
