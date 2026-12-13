import { ControlPressable } from "@/components/control";
import { color, radius, semantic, space, touchTarget, typography } from '@/theme';
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from '@/components/feedback';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTravelerStore } from "@/features/traveler/store";
import { apiClient } from "@/services/api-client";

const sentiment = {
  POSITIVE: { label: "Tích cực", color: color.success },
  NEUTRAL: { label: "Trung lập", color: color.muted },
  NEGATIVE: { label: "Tiêu cực", color: color.danger },
};

type SummaryResponse = {
  stats: { count: number; average: number | null; sampleCount: number };
} & (
  | {
      status: "INSUFFICIENT" | "UNAVAILABLE";
    }
  | {
      status: "READY";
      generatedAt: string;
      summary: {
        sentiment: {
          label: keyof typeof sentiment;
          count: number;
          percent: number;
        }[];
        topics: {
          topic: string;
          label: string;
          positive: number;
          negative: number;
          count: number;
        }[];
      };
    }
);

export function ReviewSummaryCard({
  hotelId,
  loadOnMount = false,
}: {
  hotelId: string;
  loadOnMount?: boolean;
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const session = useTravelerStore((state) => state.session);
  const query = useQuery({
    queryKey: [
      "ai-review-summary",
      hotelId,
      session?.mode === "api" ? session.sessionId : "public",
    ],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<SummaryResponse>(
          "/ai/hotels/" + encodeURIComponent(hotelId) + "/review-summary",
          { signal },
        )
      ).data,
    enabled: loadOnMount,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const result = query.isError || query.isFetching ? undefined : query.data;

  const topics = result?.status === "READY" ? result.summary.topics : [];
  const highlights = topics
    .filter((item) => item.positive > 0)
    .sort((a, b) => b.positive - a.positive)
    .slice(0, 3)
    .map((item) => item.label);
  const improvements = topics
    .filter((item) => item.negative > 0)
    .sort((a, b) => b.negative - a.negative)
    .slice(0, 3)
    .map((item) => item.label);
  const details =
    result?.status === "READY" ? (
      <>
        <Text style={styles.muted}>
          Mẫu phân tích · {result.stats.sampleCount} nhận xét gần nhất ·{" "}
          {new Date(result.generatedAt).toLocaleDateString("vi-VN")}
        </Text>
        {result.summary.sentiment.map((item) => (
          <View key={item.label} style={styles.metric}>
            <Text
              style={[styles.label, { color: sentiment[item.label].color }]}
            >
              {sentiment[item.label].label}
            </Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  {
                    width: `${item.percent}%`,
                    backgroundColor: sentiment[item.label].color,
                  },
                ]}
              />
            </View>
            <Text style={styles.muted}>
              {item.count} · {item.percent.toLocaleString("vi-VN")}%
            </Text>
          </View>
        ))}
        {highlights.length ? (
          <Text style={styles.muted}>
            <Text style={styles.label}>Được khen nhiều · </Text>
            {highlights.join(", ")}
          </Text>
        ) : null}
        {improvements.length ? (
          <Text style={styles.muted}>
            <Text style={styles.label}>Cần cải thiện · </Text>
            {improvements.join(", ")}
          </Text>
        ) : null}
        {topics.length ? (
          <Text style={styles.label}>Chủ đề được nhắc đến</Text>
        ) : null}
        {topics.map((item) => (
          <Text key={item.topic} style={styles.muted}>
            {item.label} · {item.count} lượt nhắc · {item.positive} khen ·{" "}
            {item.negative} chê
          </Text>
        ))}
      </>
    ) : null;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>AI tóm tắt đánh giá</Text>
      {result ? (
        <Text style={styles.muted}>
          {result.stats.count} đánh giá công khai
          {result.stats.average !== null
            ? " · " + result.stats.average.toLocaleString("vi-VN") + "/10"
            : ""}
        </Text>
      ) : null}
      {reportOpen ? null : details}
      {result?.status === "READY" ? (
        <ControlPressable
          accessibilityRole="button"
          onPress={() => setReportOpen(true)}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Xem báo cáo tóm tắt</Text>
        </ControlPressable>
      ) : null}
      <Modal accessibilityLabel="Báo cáo tóm tắt đánh giá"
        visible={reportOpen && result?.status === "READY"}
        transparent
        animationType="fade"
        onRequestClose={() => setReportOpen(false)}
      >
        <SafeAreaView style={styles.reportOverlay}>
          <View style={[styles.card, styles.report]}>
            <View style={styles.reportHeader}>
              <Text accessibilityRole="header" style={styles.title}>
                Báo cáo tóm tắt đánh giá
              </Text>
              <ControlPressable
                accessibilityRole="button"
                onPress={() => setReportOpen(false)}
                style={styles.button}
              >
                <Text style={styles.buttonText}>Đóng báo cáo</Text>
              </ControlPressable>
            </View>
            <ScrollView
              style={styles.reportScroll}
              contentContainerStyle={styles.reportContent}
            >
              {reportOpen ? details : null}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
      {result?.status === "INSUFFICIENT" ? (
        <Text style={styles.muted}>
          Cần ít nhất 3 đánh giá công khai có nhận xét để phân tích.
        </Text>
      ) : null}
      {query.isError || result?.status === "UNAVAILABLE" ? (
        <Text accessibilityRole="alert" style={styles.muted}>
          Tạm thời chưa tải được tóm tắt. Bạn vẫn có thể đọc các đánh giá.
        </Text>
      ) : null}
      <ControlPressable
        accessibilityRole="button"
        disabled={query.isFetching}
        accessibilityState={{ busy: query.isFetching, disabled: query.isFetching }}
        onPress={() => void query.refetch()}
        style={styles.button}
      >
        <Text style={styles.buttonText}>
          {query.isFetching
            ? "Đang phân tích…"
            : result?.status === "READY"
              ? "Cập nhật tóm tắt"
              : query.isError || result?.status === "UNAVAILABLE"
                ? "Thử lại"
                : "Xem tóm tắt"}
        </Text>
      </ControlPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.xl,
    borderColor: color.border,
    borderWidth: 1,
    padding: space.lg,
    gap: space.md,
  },
  reportOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.lg,
    backgroundColor: color.scrim,
  },
  report: { width: "100%", maxWidth: 640, maxHeight: "90%" },
  reportHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.md,
  },
  reportScroll: { flexGrow: 0, flexShrink: 1 },
  reportContent: { gap: space.md },
  title: { ...typography.heading, fontFamily: typography.family.semibold, color: color.foreground },
  label: { ...typography.label, fontFamily: typography.family.semibold, color: color.foreground },
  muted: { ...typography.label, fontFamily: typography.family.regular, color: color.muted },
  metric: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.md,
  },
  track: {
    flex: 1,
    minWidth: 48,
    backgroundColor: color.surfaceSubtle,
    borderRadius: 8,
    height: 7,
    overflow: "hidden",
  },
  bar: { height: "100%", borderRadius: 8 },
  button: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: touchTarget.standard,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: semantic.ai.surface,
  },
  buttonText: { ...typography.label, fontFamily: typography.family.semibold, color: semantic.ai.text },
});
