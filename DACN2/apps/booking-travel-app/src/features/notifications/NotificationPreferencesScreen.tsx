import { ValidationMessage } from '@/components/control';
import { color, interaction } from '@/theme';
import { router } from "expo-router";
import { Switch, View } from "react-native";
import { useTravelerStore } from "@/features/traveler/store";
import { Button, Card, T, TravelerScaffold } from "@/features/traveler/ui";
import { useNotificationPreferences } from "./api";

export function NotificationPreferencesScreen() {
  const session = useTravelerStore((state) => state.session);
  const user = session?.mode === "api" ? session.userId : undefined;
  const { query, update } = useNotificationPreferences(user);

  return (
    <TravelerScaffold title="Cài đặt thông báo" back>
      {!user ? <Button label="Đăng nhập" onPress={() => router.push("/auth/login")} /> : null}
      {user && query.isPending ? <T>Đang tải cài đặt…</T> : null}
      {query.isError ? <Button label="Tải lại cài đặt" onPress={() => void query.refetch()} /> : null}
      {query.data ? <>
        <Card>
          <T weight="bold">Đặt phòng và bảo mật</T>
          <T>Thông báo quan trọng luôn bật. Push cần quyền của thiết bị.</T>
        </Card>
        {([
          ["Ưu đãi", "dealsInApp", "dealsPush"],
          ["Theo dõi phòng", "roomAlertsInApp", "roomAlertsPush"],
          ["Tin nhắn", "chatInApp", "chatPush"],
        ] as const).map(([label, inApp, push]) => (
          <Card key={inApp}>
            <T weight="bold">{label}</T>
            {([[inApp, "Trong ứng dụng"], [push, "Push"]] as const).map(([key, channel]) => (
              <View key={key} style={{flexDirection: "row", alignItems: "center", justifyContent: "space-between"}}>
                <T>{channel}</T>
                <Switch
                  accessibilityLabel={`${label} · ${channel}`}
                  value={query.data?.[key] ?? true}
                  trackColor={{ false: color.borderControl, true: color.primary }}
                  thumbColor={update.isPending ? interaction.disabled.background : color.surface}
                  disabled={update.isPending}
                  onValueChange={(value) => update.mutate({ [key]: value })}
                />
              </View>
            ))}
          </Card>
        ))}
        {update.isError ? <ValidationMessage accessibilityRole="alert">Chưa lưu được. Vui lòng thử lại.</ValidationMessage> : null}
      </> : null}
    </TravelerScaffold>
  );
}
