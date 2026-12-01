import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { HotelRecommendation } from "./hotel-recommendations";
import { colors } from "./theme";
import { T } from "./ui";

export function HotelMatchExplanation({
  recommendation: { matchScore, matchBreakdown, reasons },
}: {
  recommendation: HotelRecommendation;
}) {
  const [expanded, setExpanded] = useState(false);

  if (matchScore == null || !matchBreakdown?.length) {
    return reasons.length ? (
      <T style={styles.fallback}>{reasons.join(" · ")}</T>
    ) : null;
  }

  return (
    <View style={styles.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={styles.header}
      >
        <T style={styles.score} weight="bold">
          {matchScore}% phù hợp với sở thích
        </T>
        <T style={styles.score} weight="semibold">
          {expanded ? "Thu gọn" : "Xem lý do"}
        </T>
      </Pressable>
      {expanded ? (
        <View style={styles.details}>
          {matchBreakdown.map((factor) => (
            <View key={factor.code} style={styles.factor}>
              <T style={styles.label}>{factor.label}</T>
              <T style={styles.points} weight="semibold">
                {factor.points}/{factor.maxPoints} điểm
              </T>
            </View>
          ))}
          <T style={styles.notes}>
            Điểm ước tính từ sở thích đã lưu và thông tin khách sạn đã công bố.
          </T>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  header: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 12,
    paddingVertical: 8,
  },
  score: { color: colors.primaryDark, fontSize: 14 },
  details: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10, gap: 8 },
  factor: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  label: { flex: 1, color: colors.ink, fontSize: 13 },
  points: { color: colors.primaryDark, fontSize: 13 },
  notes: { color: colors.muted, fontSize: 12 },
  fallback: { color: colors.muted, fontSize: 13, paddingHorizontal: 4 },
});
