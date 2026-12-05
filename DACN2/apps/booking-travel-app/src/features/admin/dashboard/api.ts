import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { useTravelerStore } from "@/features/traveler/store";

export type AdminDashboardSummary = {
  generatedAt: string;
  bookings: {
    count: number;
    from: string;
    to: string;
    period: "ROLLING_7_DAYS";
  };
  monthlyTransactions: {
    from: string;
    to: string;
    values: {
      currency: string;
      collectedAtProperty: string;
      collectedOnline: string;
      refunded: string;
      netTransactionValue: string;
    }[];
  };
  activities: {
    id: string;
    action: "SUBMITTED" | "APPROVED" | "REJECTED";
    hotelName: string;
    occurredAt: string;
  }[];
};

export function useAdminDashboardSummary() {
  const session = useTravelerStore((state) => state.session);
  const enabled = session?.mode === "api" && session.role === "ADMIN";
  return useQuery({
    queryKey: [
      "admin",
      "dashboard",
      "summary",
      enabled ? session.userId : "",
      enabled ? session.sessionId : "",
    ],
    queryFn: async () =>
      (await apiClient.get<AdminDashboardSummary>("/admin/dashboard/summary"))
        .data,
    enabled,
    staleTime: 5_000,
    refetchOnMount: "always",
    retry: false,
  });
}

export function useAdminRecentTransactions() {
  const session = useTravelerStore((state) => state.session);
  const enabled = session?.mode === "api" && session.role === "ADMIN";
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  const end = new Date(`${today}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return useQuery({
    queryKey: [
      "admin",
      "dashboard",
      "transactions",
      session?.mode === "api" ? session.userId : "",
      today,
    ],
    queryFn: async () =>
      (
        await apiClient.get<{
          series: {
            key: string;
            collectedAtProperty: string;
            collectedOnline: string;
          }[];
        }>("/admin/analytics", {
          params: {
            dateFrom: start.toISOString().slice(0, 10),
            dateTo: end.toISOString().slice(0, 10),
            granularity: "DAY",
            timezone: "Asia/Ho_Chi_Minh",
          },
        })
      ).data,
    enabled,
    staleTime: 5000,
    retry: false,
  });
}
