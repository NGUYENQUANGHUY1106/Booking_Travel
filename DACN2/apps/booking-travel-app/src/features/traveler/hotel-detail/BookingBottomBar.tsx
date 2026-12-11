import { color, interaction, radius, space, typography } from "@/theme";
import { ControlPressable } from "@/components/control";
import { useDisplayMoney } from '../display-preferences';
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../theme";
import { T } from "../ui";

export function BookingBottomBar({
  price,
  currency,
  roomSelected,
  disabled,
  needsDates = false,
  onPress,
}: {
  price: string | null;
  currency: string | null;
  roomSelected: boolean;
  disabled: boolean;
  needsDates?: boolean;
  onPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  const money = useDisplayMoney();
  const formatted = price ? money(price, currency || "VND") : null;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.copy}>
        <T localized style={styles.label}>
          {formatted ? "Giá tham khảo từ / đêm" : "Giá phòng"}
        </T>
        <T weight="bold" style={styles.price}>
          {formatted ?? "Chưa có giá"}
        </T>
      </View>
      <ControlPressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={[styles.button, disabled && styles.disabled]}
      >
        <T localized weight="semibold" style={styles.buttonText}>
          {needsDates ? 'Chọn ngày lưu trú' : roomSelected ? "Tiếp tục đặt phòng" : "Chọn phòng"}
        </T>
      </ControlPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    paddingTop: space.md,
    paddingHorizontal: space.lg,
    gap: space.md,
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
  },
  copy: { flex: 1 },
  label: { color: colors.muted, fontSize: 11 },
  price: { color: color.primary, ...typography.body, fontVariant: ["tabular-nums"] },
  button: {
    flex: 1,
    minHeight: space.page,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  disabled: { backgroundColor: interaction.disabled.foreground },
  buttonText: { color: colors.white, textAlign: "center" },
});
