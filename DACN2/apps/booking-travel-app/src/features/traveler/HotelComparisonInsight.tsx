import { color, radius, semantic, space, typography } from "@/theme";
import { useState } from 'react';
import { View } from 'react-native';
import { useMutation } from '@tanstack/react-query';

import { apiClient } from '@/services/api-client';
import type { ComparisonStay } from './public-hotels';
import { colors } from './theme';
import { Button, Card, Chip, T } from './ui';

const priorities = {
  PRICE: 'Giá thấp',
  RATING: 'Điểm khách chấm',
  FLEXIBILITY: 'Hủy miễn phí',
} as const;
type Priority = keyof typeof priorities;

type Insight = {
  source: 'GEMINI' | 'DATABASE';
  model: string | null;
  hotels: { id: string; name: string }[];
  sections: { criterion: string; title: string; facts: string[]; summary?: string | null }[];
  priorityHotelIds: string[];
  unavailableIds: string[];
};

export function HotelComparisonInsight({ hotelIds, stay, refreshComparison }: {
  hotelIds: string[];
  stay?: ComparisonStay;
  refreshComparison: () => void;
}) {
  const [priority, setPriority] = useState<Priority>();
  const insight = useMutation({
    mutationFn: async () => (await apiClient.post<Insight>('/ai/hotel-comparison', {
      hotelIds: hotelIds.join(','),
      ...stay,
      priority,
    })).data,
  });
  const result = insight.data;
  const matches = result?.hotels.filter((hotel) => result.priorityHotelIds.includes(hotel.id)) ?? [];

  return (
    <Card>
      <T accessibilityRole="header" weight="semibold" style={typography.heading}>AI phân tích khách sạn</T>
      <T style={{ color: colors.muted }}>Chọn tiêu chí ưu tiên nếu bạn muốn xem lựa chọn phù hợp.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {(Object.keys(priorities) as Priority[]).map((value) => (
          <Chip
            key={value}
            label={priorities[value]}
            selected={value === priority}
            small
            onPress={() => {
              setPriority((current) => current === value ? undefined : value);
              insight.reset();
            }}
          />
        ))}
      </View>
      <Button
        label={insight.isPending ? 'Đang phân tích…' : result ? 'Phân tích lại' : 'Phân tích các lựa chọn'}
        disabled={insight.isPending}
        onPress={() => insight.mutate()}
        compact
      />
      {insight.isError ? (
        <>
          <T accessibilityRole="alert" style={{ color: colors.error }}>
            Chưa tải được phân tích. Hãy thử lại hoặc cập nhật bảng so sánh.
          </T>
          <Button label="Cập nhật bảng so sánh" onPress={refreshComparison} secondary compact />
        </>
      ) : null}
      {result ? (
        <>
          <T style={{ ...typography.caption, color: color.ai, backgroundColor: semantic.ai.surface, padding: space.sm, borderRadius: radius.md }}>
            {result.source === 'GEMINI' ? `Gemini · ${result.model}` : 'Tóm tắt từ dữ liệu khách sạn'}
          </T>
          {result.unavailableIds.length ? (
            <Button label="Khách sạn đã thay đổi · Cập nhật bảng" onPress={refreshComparison} secondary compact />
          ) : null}
          {priority ? (
            <T weight="semibold">
              {matches.length
                ? `Phù hợp với ưu tiên ${priorities[priority].toLowerCase()}: ${matches.map((hotel) => hotel.name).join(', ')}`
                : `Chưa tìm được lựa chọn có dữ liệu phù hợp với ưu tiên ${priorities[priority].toLowerCase()}.`}
            </T>
          ) : null}
          {result.sections.map((section) => (
            <View key={section.criterion} style={{ gap: space.xs, borderTopWidth: 1, borderTopColor: color.border, paddingTop: space.md }}>
              <T weight="semibold">{section.title}</T>
              {section.summary ? <T style={{ color: colors.muted }}>{section.summary}</T> : null}
              {result.hotels.map((hotel, index) => (
                <T key={hotel.id}><T weight="semibold">{hotel.name}</T> · {section.facts[index]}</T>
              ))}
            </View>
          ))}
        </>
      ) : null}
    </Card>
  );
}
