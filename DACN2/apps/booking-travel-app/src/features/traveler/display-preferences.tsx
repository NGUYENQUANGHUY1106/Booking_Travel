import { usePathname } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { useTravelerStore } from "./store";
import {
  formatDisplayPrice,
  type DisplayCurrency,
  type DisplayLanguage,
} from "./money";
import { ENGLISH_LABELS } from "./english-labels";

export type DisplayPreferences = {
  displayLanguage: DisplayLanguage;
  displayCurrency: DisplayCurrency;
};

type DisplayRate = {
  vndPerUsd: number;
  date: string;
  source: string;
  expiresAt: string;
};

const DEFAULT_SETTINGS: DisplayPreferences = {
  displayLanguage: "vi",
  displayCurrency: "VND",
};
const SETTINGS_PATH = "/users/me/display-preferences";

function useDisplayPreferencesQuery() {
  const session = useTravelerStore((state) => state.session);
  const guest = useTravelerStore((state) => state.guestDisplayPreferences);
  const userId = session?.mode === "api" ? session.userId : undefined;
  const queryKey = ["display-preferences", userId] as const;
  const query = useQuery({
    queryKey,
    queryFn: async () =>
      (await apiClient.get<DisplayPreferences>(SETTINGS_PATH)).data,
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: false,
  });
  return {
    settings: userId ? (query.data ?? DEFAULT_SETTINGS) : guest,
    userId,
    query,
  };
}

const DisplaySettingsContext = createContext<
  | (ReturnType<typeof useDisplayPreferencesQuery> &
      ReturnType<typeof useReferenceRate>)
  | null
>(null);

export function DisplayPreferencesProvider({ children }: PropsWithChildren) {
  const display = useDisplayPreferencesQuery();
  const language = display.settings.displayLanguage;
  const pathname = usePathname();
  const inCustomer = pathname === "/user" || pathname.startsWith("/user/");
  useEffect(() => {
    if (Platform.OS === "web" && inCustomer) document.documentElement.lang = language;
  }, [inCustomer, language]);
  const reference = useReferenceRate(
    display.settings.displayCurrency === "USD",
  );
  return (
    <DisplaySettingsContext.Provider value={{ ...display, ...reference }}>
      {children}
    </DisplaySettingsContext.Provider>
  );
}

export function useDisplayPreferences() {
  const display = useContext(DisplaySettingsContext);
  if (!display) throw new Error("DisplayPreferencesProvider is missing");
  return display;
}

export function useSaveDisplayPreferences() {
  const { userId } = useDisplayPreferences();
  const queryClient = useQueryClient();
  const setGuest = useTravelerStore(
    (state) => state.setGuestDisplayPreferences,
  );
  const mutation = useMutation({
    mutationFn: async ({
      input,
      target,
    }: {
      input: DisplayPreferences;
      target?: string;
    }) => {
      if (!target) {
        setGuest(input);
        return input;
      }
      return (await apiClient.patch<DisplayPreferences>(SETTINGS_PATH, input))
        .data;
    },
    onSuccess: async (data, { target }) => {
      if (!target) return;
      const key = ["display-preferences", target];
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData(key, data);
    },
  });
  return {
    ...mutation,
    mutate: (input: DisplayPreferences) =>
      mutation.mutate({ input, target: userId }),
  };
}

export function useTravelerLanguage() {
  const displayLanguage =
    useContext(DisplaySettingsContext)?.settings.displayLanguage ?? "vi";
  return useCallback(
    (label: string) => {
      if (displayLanguage !== "en" || !Object.hasOwn(ENGLISH_LABELS, label))
        return label;
      return ENGLISH_LABELS[label];
    },
    [displayLanguage],
  );
}

function useReferenceRate(enabled: boolean) {
  const [now, setNow] = useState(Date.now);
  const query = useQuery({
    queryKey: ["display-rate", "USD/VND"],
    queryFn: async () =>
      (await apiClient.get<{ rate: DisplayRate | null }>("/users/display-rate"))
        .data.rate,
    enabled,
    retry: false,
    staleTime: 30 * 60_000,
    refetchInterval: 30 * 60_000,
  });

  const expiresAt = query.data?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const delay = Math.max(0, Date.parse(expiresAt) - Date.now());
    const timeout = setTimeout(() => setNow(Date.now()), delay + 1);
    return () => clearTimeout(timeout);
  }, [expiresAt]);

  return {
    rate:
      query.data &&
      Date.parse(query.data.expiresAt) > Math.max(now, query.dataUpdatedAt)
        ? query.data
        : null,
    ratePending: query.isPending,
    now: Math.max(now, query.dataUpdatedAt),
  };
}

export function useDisplayMoney() {
  const { settings, rate, now } = useDisplayPreferences();
  return (amount: number | string, currency: string) =>
    formatDisplayPrice(amount, currency, settings, rate, now);
}
