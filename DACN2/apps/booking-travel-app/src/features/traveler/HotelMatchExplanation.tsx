import { ControlPressable } from "@/components/control";
import { color, radius, semantic, space, touchTarget, typography } from "@/theme";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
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
      <ControlPressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        onPress={() => setExpanded((open) => !open)}
        style={styles.header}
      >
        <T style={styles.score} weight="bold">
          {matchScore}% phù hợp với sở thích
        </T>
        <T style={styles.score} weight="semibold">
          {expanded ? "Thu gọn" : "Xem lý do"}
        </T>
      </ControlPressable>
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
    backgroundColor: semantic.ai.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
  },
  header: {
    minHeight: touchTarget.standard,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space.md,
    paddingVertical: space.sm,
  },
  score: { ...typography.label, color: color.ai, fontVariant: ["tabular-nums"] },
  details: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space.md, gap: space.sm },
  factor: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  label: { flex: 1, color: colors.ink, fontSize: 13 },
  points: { color: colors.primaryDark, fontSize: 13 },
  notes: { color: colors.muted, fontSize: 12 },
  fallback: { color: colors.muted, fontSize: 13, paddingHorizontal: 4 },
});
