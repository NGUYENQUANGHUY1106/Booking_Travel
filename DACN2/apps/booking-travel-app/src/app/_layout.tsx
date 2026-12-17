import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname } from "expo-router";
import { useFonts } from "expo-font";
import { APP_FONTS } from "@/theme/fonts";
import { color } from "@/theme";
import { useReducedMotion } from "@/theme/use-reduced-motion";
import { Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useTravelerStore } from "@/features/traveler/store";
import { clearOwnerDashboardCache } from "@/features/hotel-owner/dashboard/model";
import { registerPushDeviceToken } from "@/features/notifications";

const ScreenLogger = __DEV__
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep the source map out of release bundles.
  ? (require("@/dev/ScreenLogger") as typeof import("@/dev/ScreenLogger")).ScreenLogger
  : null;

export default function RootLayout() {
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (Platform.OS === "web" && pathname !== "/user" && !pathname.startsWith("/user/")) {
      document.documentElement.lang = "vi";
    }
  }, [pathname]);
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  const [queryClient] = useState(() => new QueryClient());
  const session = useTravelerStore((state) => state.session);
  const apiSession = session?.mode === "api" ? session : undefined;
  useEffect(() => {
    if (!apiSession) return;
    void registerPushDeviceToken().catch(() => undefined);
  }, [apiSession]);
  useEffect(
    () =>
      useTravelerStore.subscribe((state, previous) => {
        const current = state.session;
        const old = previous.session;
        if (
          old?.mode === "api" &&
          (current?.mode !== "api" ||
            current.userId !== old.userId ||
            current.sessionId !== old.sessionId ||
            current.role !== old.role)
        ) {
          clearOwnerDashboardCache(queryClient);
          for (const key of [
            "owner-application",
            "owner-application-notifications",
            "owner-hotels",
            "owner-rooms",
            "owner-verification",
            "admin",
            "conversation",
            "conversations",
          ]) {
            void queryClient.cancelQueries({ queryKey: [key] });
            queryClient.removeQueries({ queryKey: [key] });
          }
        }
      }),
    [queryClient],
  );
  if (!fontsLoaded && !fontError) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {ScreenLogger && <ScreenLogger live={!!apiSession} />}
        <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? "none" : undefined, contentStyle: { backgroundColor: color.background } }} />
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
