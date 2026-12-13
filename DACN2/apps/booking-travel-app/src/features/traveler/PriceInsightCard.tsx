import { color, radius, space, typography } from "@/theme";
import { View } from "react-native";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import type { ServerBookingQuote } from './booking-quote-api';
import { colors } from './theme';
import { Button, Card, T } from './ui';

type Insight = {
  currentNightly: string;
  currency: string;
  explanation: string;
} & (
  | { status: 'INSUFFICIENT_HISTORY'; confidence: 'LOW' }
  | {
      status: 'READY';
      label: 'LOWER' | 'TYPICAL' | 'HIGHER';
      confidence: 'MEDIUM' | 'HIGH';
      comparison: 'SEASONAL' | 'DAY_TYPE';
      baselineNightly: string;
      typicalRange: { lower: string; upper: string };
      sampleNights: number;
    }
);

const LABELS = {
  LOWER: 'Thấp hơn mức thường thấy',
  TYPICAL: 'Trong khoảng thường thấy',
  HIGHER: 'Cao hơn mức thường thấy',
};

export function PriceInsightCard({ quote }: { quote: ServerBookingQuote }) {
  const [requested, setRequested] = useState(false);
  const query = useQuery({
    queryKey: ['price-insight', quote.quoteId],
    queryFn: async ({ signal }) =>
      (await apiClient.post<Insight>('/ai/price-insight', { quoteId: quote.quoteId }, { signal })).data,
    enabled: requested,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const data = query.data;
  const format = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: quote.currency });
  const money = (amount: string) => format.format(Number(amount));

  return (
    <Card>
      <T accessibilityRole="header" weight="semibold" style={typography.heading}>Phân tích giá</T>
      {!requested ? <Button secondary compact label="Xem phân tích giá" onPress={() => setRequested(true)} /> : null}
      {query.isFetching ? <T accessibilityLiveRegion="polite">Đang đối chiếu lịch sử giá…</T> : null}
      {query.isError ? (
        <>
          <T accessibilityRole="alert">Tạm thời chưa tải được phân tích giá.</T>
          <Button secondary compact label="Thử lại phân tích giá" onPress={() => void query.refetch()} />
        </>
      ) : null}
      {data ? (
        <>
          <View style={{ backgroundColor: color.surfaceSubtle, borderRadius: radius.md, padding: space.md, gap: space.xs }}>
            <T style={{ color: colors.primaryDark }} weight="semibold">
              {data.status === 'READY' ? LABELS[data.label] : 'Chưa đủ lịch sử giá'}
            </T>
            <T>Giá hiện tại mỗi phòng mỗi đêm</T>
            <T weight="semibold" style={{ ...typography.heading, fontVariant: ["tabular-nums"] }}>{money(data.currentNightly)}</T>
          </View>
          {data.status === 'READY' ? (
            <>
              <T>Khoảng thường thấy: {money(data.typicalRange.lower)} – {money(data.typicalRange.upper)}</T>
              <T>Giá trung vị tham chiếu: {money(data.baselineNightly)}</T>
              <T style={{ color: colors.muted }}>
                Độ tin cậy {data.confidence === 'HIGH' ? 'cao' : 'vừa'} · {data.comparison === 'SEASONAL' ? 'Cùng mùa và nhóm ngày' : 'Cùng nhóm ngày trong tuần'} · Tối thiểu {data.sampleNights} đêm mỗi nhóm
              </T>
            </>
          ) : null}
          <T>{data.explanation}</T>
          <T style={{ color: colors.muted, fontSize: 12 }}>
            So giá phòng trước ưu đãi. Thanh toán theo báo giá. Giá tương lai có thể thay đổi.
          </T>
        </>
      ) : null}
    </Card>
  );
}
