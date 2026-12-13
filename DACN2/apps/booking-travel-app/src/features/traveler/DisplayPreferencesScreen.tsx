import { color, space, typography } from "@/theme";
import { View } from "react-native";
import {
  useDisplayPreferences,
  useSaveDisplayPreferences,
  useTravelerLanguage,
} from "./display-preferences";
import { Card, Chip, T, TravelerScaffold, Button } from "./ui";

export function DisplayPreferencesScreen() {
  const { settings, userId, query, rate, ratePending } =
    useDisplayPreferences();
  const save = useSaveDisplayPreferences();
  const t = useTravelerLanguage();
  const loading = Boolean(userId && query.isPending);

  return (
    <TravelerScaffold editorial title="Ngôn ngữ và tiền tệ" back>
      {loading ? <T>{t("Đang tải cài đặt…")}</T> : null}
      {userId && query.isError ? (
        <Card style={{ borderWidth: 1, borderColor: color.border }}>
          <T accessibilityRole="alert">{t("Không tải được cài đặt.")}</T>
          <Button
            secondary
            label="Thử lại"
            onPress={() => void query.refetch()}
          />
        </Card>
      ) : null}
      {!loading && !(userId && query.isError) ? (
        <View
          pointerEvents={save.isPending ? "none" : "auto"}
          style={{ gap: 16 }}
        >
          <Card style={{ borderWidth: 1, borderColor: color.border }}>
            <T accessibilityRole="header" weight="semibold" style={typography.body}>{t("Ngôn ngữ")}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Chip
                label="Tiếng Việt"
                selected={settings.displayLanguage === "vi"}
                onPress={() =>
                  save.mutate({ ...settings, displayLanguage: "vi" })
                }
              />
              <Chip
                label="English"
                selected={settings.displayLanguage === "en"}
                onPress={() =>
                  save.mutate({ ...settings, displayLanguage: "en" })
                }
              />
            </View>
          </Card>
          <Card style={{ borderWidth: 1, borderColor: color.border }}>
            <T accessibilityRole="header" weight="semibold" style={typography.body}>{t("Tiền tệ hiển thị")}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Chip
                label="VND"
                selected={settings.displayCurrency === "VND"}
                onPress={() =>
                  save.mutate({ ...settings, displayCurrency: "VND" })
                }
              />
              <Chip
                label="USD"
                selected={settings.displayCurrency === "USD"}
                onPress={() =>
                  save.mutate({ ...settings, displayCurrency: "USD" })
                }
              />
            </View>
            <T>
              {t(
                "Giá quy đổi chỉ để tham khảo. Số tiền thanh toán hiển thị theo giá gốc.",
              )}
            </T>
            {settings.displayCurrency === "USD" && !ratePending ? (
              <T>
                {rate
                  ? `${t("USD đang dùng tỷ giá tham khảo từ Frankfurter.")} (${rate.date})`
                  : t("Tỷ giá chưa có. Ứng dụng đang hiển thị giá gốc.")}
              </T>
            ) : null}
          </Card>
          {save.isPending ? <T>{t("Đang lưu…")}</T> : null}
          {save.isSuccess ? (
            <T accessibilityLiveRegion="polite">{t("Đã lưu cài đặt.")}</T>
          ) : null}
          {save.isError ? (
            <T accessibilityRole="alert">
              {t("Không lưu được cài đặt. Vui lòng thử lại.")}
            </T>
          ) : null}
        </View>
      ) : null}
    </TravelerScaffold>
  );
}
