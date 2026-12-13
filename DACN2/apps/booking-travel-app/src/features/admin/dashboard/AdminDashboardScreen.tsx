import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { useTravelerStore } from "@/features/traveler/store";
import { useHotelReviewQueue } from "../hotel-moderation/queries";
import { useFraudList } from "../fraud/api";
import { useOwnerReviewQueue } from "../owner-verification/queries";
import { ControlPressable } from "@/components/control";
import { breakpoint, color, radius, semantic, space, typography } from "@/theme";
import { AdminButton, AdminPage } from "../shared/ui";
import { useAdminDashboardSummary, useAdminRecentTransactions } from "./api";
import {
  AdminText,
  DashboardKpiCard,
  DashboardSkeleton,
  PendingTasksPanel,
  RecentActivityPanel,
  RevenueBarChart,
  dashboardStyles,
  openAdminDestination,
} from "./components";
import { ADMIN_DASHBOARD_DEMO } from "./mock";
import { parseDashboardScenario } from "./service";
import type { DashboardKpi, PendingTask, RecentActivity } from "./types";
import { useAdminDashboard } from "./useAdminDashboard";

const DATE_FORMAT = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const ACTIVITY_TIME_FORMAT = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function AdminDashboardScreen() {
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ demoState?: string }>();
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const session = useTravelerStore((state) => state.session);
  const apiMode = session?.mode === "api";
  const adminName = useTravelerStore((state) => state.profile.name);
  const demo = useAdminDashboard(
    parseDashboardScenario(params.demoState),
    !apiMode,
  );
  const ownerQueue = useOwnerReviewQueue(
    {
      status: "PENDING",
      page: 1,
      limit: 1,
      sortBy: "submittedAt",
      sortOrder: "desc",
    },
    apiMode,
  );
  const hotelQueue = useHotelReviewQueue({ page: 1, limit: 1, sort: "newest" });
  const summary = useAdminDashboardSummary();
  const recentTransactions = useAdminRecentTransactions();
  const fraudQueue = useFraudList({ page: 1, status: "OPEN" });
  const stacked = width < breakpoint.desktop + space.page * 2;
  const singleColumn = width < breakpoint.compact + space.xxl;
  const headerData = demo.data ?? ADMIN_DASHBOARD_DEMO;
  const hotelCount = hotelQueue.data?.total;
  const ownerCount = ownerQueue.data?.summary.pending;
  const fraudCount = fraudQueue.data?.open;
  const bookingsCount = summary.data?.bookings.count;
  const monthlyVnd = summary.data?.monthlyTransactions?.values.find(
    (item) => item.currency === "VND",
  );
  const onlineCollected = monthlyVnd
    ? `${new Intl.NumberFormat("vi-VN").format(Number(monthlyVnd.collectedOnline))} ₫`
    : "0 ₫";

  const apiKpis: DashboardKpi[] = [
    {
      id: "revenue",
      label: "Thu online tháng này",
      displayValue:
        summary.isError || summary.isPending ? "—" : onlineCollected,
      supportingText: summary.isError
        ? "Không tải được dữ liệu"
        : summary.isPending
          ? "Đang tải..."
          : "Không gồm tiền khách trả trực tiếp khách sạn",
      tone: "neutral",
    },
    {
      id: "bookings",
      label: "Đặt phòng mới",
      displayValue: bookingsCount === undefined ? "—" : String(bookingsCount),
      supportingText: summary.isError
        ? "Không tải được dữ liệu"
        : bookingsCount === undefined
          ? "Đang tải..."
          : "Trong 7 ngày qua",
      tone: "primary",
    },
    {
      id: "hotels",
      label: "Khách sạn chờ duyệt",
      displayValue: hotelCount === undefined ? "—" : String(hotelCount),
      supportingText: hotelQueue.isError
        ? "Không tải được hàng chờ"
        : hotelCount === undefined
          ? "Đang tải..."
          : hotelCount === 0
            ? "Không có hồ sơ chờ"
            : "Cần quyết định",
      tone: "warning",
    },
    {
      id: "ai",
      label: "Cảnh báo bất thường",
      displayValue: fraudCount === undefined ? "—" : String(fraudCount),
      supportingText: fraudQueue.isError
        ? "Không tải được cảnh báo"
        : fraudCount === undefined
          ? "Đang tải..."
          : fraudCount === 0
            ? "Không có cảnh báo cần xem"
            : "Cần Admin xem xét",
      tone: fraudCount ? "warning" : "neutral",
    },
  ];
  const pendingTasks: PendingTask[] = apiMode
    ? [
        {
          id: "verify-owner",
          count: ownerCount ?? null,
          label: "Xác minh chủ khách sạn",
          destination: "ownerVerification",
          state: ownerQueue.isError
            ? "error"
            : ownerCount === undefined
              ? "loading"
              : undefined,
          onRetry: ownerQueue.isError
            ? () => void ownerQueue.refetch()
            : undefined,
        },
        {
          id: "approve-hotel",
          count: hotelCount ?? null,
          label: "Khách sạn chờ duyệt",
          destination: "hotelModeration",
          state: hotelQueue.isError
            ? "error"
            : hotelCount === undefined
              ? "loading"
              : undefined,
          onRetry: hotelQueue.isError
            ? () => void hotelQueue.refetch()
            : undefined,
        },
        {
          id: "review-flag",
          count: fraudCount ?? null,
          label: "Cảnh báo cần xem",
          destination: "fraud",
          state: fraudQueue.isError
            ? "error"
            : fraudCount === undefined
              ? "loading"
              : undefined,
          onRetry: fraudQueue.isError
            ? () => void fraudQueue.refetch()
            : undefined,
        },
      ]
    : (demo.data?.pendingTasks ?? []);
  const apiActivities: RecentActivity[] =
    summary.data?.activities.map((activity) => ({
      id: activity.id,
      time: ACTIVITY_TIME_FORMAT.format(new Date(activity.occurredAt)),
      description:
        activity.action === "SUBMITTED"
          ? `${activity.hotelName} gửi hồ sơ duyệt`
          : activity.action === "APPROVED"
            ? `${activity.hotelName} đã được duyệt`
            : `${activity.hotelName} bị từ chối`,
      status:
        activity.action === "SUBMITTED"
          ? "Chờ duyệt"
          : activity.action === "APPROVED"
            ? "Đã duyệt"
            : "Đã từ chối",
      tone: activity.action === "REJECTED" ? "warning" : "primary",
    })) ?? [];
  const refreshAll = () => {
    void Promise.all([
      summary.refetch(),
      recentTransactions.refetch(),
      ownerQueue.refetch(),
      hotelQueue.refetch(),
      fraudQueue.refetch(),
    ]);
  };

  return (
    <AdminPage
      title="Tổng quan hệ thống"
      subtitle={
        apiMode
          ? [DATE_FORMAT.format(new Date()), adminName || session?.email].filter(Boolean).join(" · ")
          : [headerData.displayDate, headerData.adminDisplayName].join(" · ")
      }
      trailing={apiMode ? <AdminButton label="Làm mới dữ liệu" variant="outline" onPress={refreshAll} /> : undefined}
      showDemoState={false}
    >
      {unavailable ? (
        <View accessibilityRole="alert" style={styles.notice}>
          <AdminText style={styles.noticeText}>
            {unavailable} chưa khả dụng với dữ liệu thật.
          </AdminText>
          <ControlPressable
            accessibilityRole="button"
            accessibilityLabel="Đóng thông báo"
            onPress={() => setUnavailable(null)}
          >
            <AdminText weight="semibold" style={styles.noticeClose}>
              Đóng
            </AdminText>
          </ControlPressable>
        </View>
      ) : null}
      {!apiMode && demo.isPending ? (
        <DashboardSkeleton stacked={stacked} />
      ) : !apiMode && demo.isError ? (
        <View accessibilityRole="alert" style={styles.errorCard}>
          <AdminText>
            Không thể tải dữ liệu tổng quan. Vui lòng thử lại.
          </AdminText>
          <ControlPressable
            accessibilityRole="button"
            onPress={() => void demo.refetch()}
            style={styles.retryButton}
          >
            <AdminText weight="semibold" style={styles.retryText}>
              Thử lại
            </AdminText>
          </ControlPressable>
        </View>
      ) : (
        <>
          <View style={dashboardStyles.kpiGrid}>
            {(apiMode ? apiKpis : (demo.data?.kpis ?? [])).map((kpi) => {
              const loading =
                apiMode &&
                (kpi.id === "hotels"
                  ? hotelQueue.isPending
                  : kpi.id === "bookings"
                    ? summary.isPending
                    : kpi.id === "ai"
                      ? fraudQueue.isPending
                      : false);
              const onRetry =
                apiMode && kpi.id === "hotels" && hotelQueue.isError
                  ? () => void hotelQueue.refetch()
                  : apiMode && kpi.id === "bookings" && summary.isError
                    ? () => void summary.refetch()
                    : apiMode && kpi.id === "ai" && fraudQueue.isError
                      ? () => void fraudQueue.refetch()
                      : undefined;
              const content = (
                <DashboardKpiCard
                  kpi={kpi}
                  loading={loading}
                  onRetry={onRetry}
                />
              );
              return (
                <View
                  key={kpi.id}
                  style={[styles.kpiSlot, stacked && styles.kpiSlotStacked, singleColumn && styles.panelStacked]}
                >
                  {kpi.id === "hotels" &&
                  !loading &&
                  !hotelQueue.isError ? (
                    <ControlPressable
                      accessibilityRole="button"
                      style={styles.kpiAction}
                      accessibilityHint="Mở hàng chờ duyệt khách sạn"
                      onPress={() =>
                        openAdminDestination(
                          "hotelModeration",
                          setUnavailable,
                          apiMode,
                        )
                      }
                    >
                      {content}
                    </ControlPressable>
                  ) : kpi.id === "ai" && !loading && !fraudQueue.isError ? (
                    <ControlPressable
                      accessibilityRole="button"
                      style={styles.kpiAction}
                      accessibilityHint="Mở cảnh báo bất thường"
                      onPress={() =>
                        openAdminDestination(
                          "fraud",
                          setUnavailable,
                          apiMode,
                        )
                      }
                    >
                      {content}
                    </ControlPressable>
                  ) : (
                    content
                  )}
                </View>
              );
            })}
          </View>
          <View
            style={[
              dashboardStyles.middleRow,
              stacked && styles.middleStacked,
            ]}
          >
            <View
              style={[
                dashboardStyles.chartCard,
                stacked && styles.panelStacked,
              ]}
            >
              <AdminText
                weight="semibold"
                style={dashboardStyles.cardTitle}
              >
                {apiMode
                  ? "Tiền đã thu từ đặt phòng"
                  : "Doanh thu theo ngày"}
              </AdminText>
              {apiMode ? (
                recentTransactions.isPending ? (
                  <View style={styles.chartEmpty}>
                    <AdminText style={styles.chartEmptyText}>
                      Đang tải giao dịch...
                    </AdminText>
                  </View>
                ) : recentTransactions.isError ? (
                  <View style={styles.chartEmpty}>
                    <AdminText style={styles.chartEmptyText}>
                      Không tải được giao dịch theo ngày.
                    </AdminText>
                    <AdminButton label="Thử lại" variant="outline" onPress={() => void recentTransactions.refetch()} />
                  </View>
                ) : recentTransactions.data?.series.some(
                    (row) =>
                      Number(row.collectedAtProperty) +
                        Number(row.collectedOnline) >
                      0,
                  ) ? (
                  <>
                    <RevenueBarChart
                      data={recentTransactions.data.series.map((row) => ({
                        day: row.key.slice(5).split("-").reverse().join("/"),
                        amount:
                          Number(row.collectedAtProperty) +
                          Number(row.collectedOnline),
                        highlighted: false,
                      }))}
                    />
                    <AdminText style={styles.chartNote}>
                      Tổng tiền thu tại quầy đã xác nhận và thanh toán online đã xác thực trong 7 ngày gần nhất.
                    </AdminText>
                  </>
                ) : (
                  <View style={styles.chartEmpty}>
                    <AdminText style={styles.chartEmptyText}>
                      Chưa có dữ liệu giao dịch theo ngày.
                    </AdminText>
                  </View>
                )
              ) : (
                <RevenueBarChart data={demo.data?.revenueByDay ?? []} demo />
              )}
            </View>
            <View
              style={[styles.pendingSlot, stacked && styles.panelStacked]}
            >
              <PendingTasksPanel
                tasks={pendingTasks}
                onUnavailable={setUnavailable}
                apiMode={apiMode}
              />
            </View>
          </View>
          <RecentActivityPanel
            activities={
              apiMode ? apiActivities : (demo.data?.recentActivities ?? [])
            }
            onUnavailable={setUnavailable}
            loading={apiMode && summary.isPending}
            error={apiMode && summary.isError}
            onRetry={() => void summary.refetch()}
            logAvailable
          />
        </>
      )}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  kpiSlot: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  kpiAction: { flex: 1 },
  kpiSlotStacked: { flexBasis: "45%" },
  middleStacked: { flexDirection: "column" },
  panelStacked: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    width: "100%",
  },
  pendingSlot: { flex: 2, minWidth: 0 },
  chartEmpty: {
    flex: 1,
    minHeight: 148,
    gap: space.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: color.background,
  },
  chartEmptyText: {
    color: color.muted,
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 12,
  },
  chartNote: { ...typography.caption, color: color.muted },
  notice: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    backgroundColor: semantic.info.surface,
    padding: space.md,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  noticeText: {
    flex: 1,
    color: color.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  noticeClose: { color: color.primary, fontSize: 12 },
  errorCard: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: color.surface,
    gap: 12,
  },
  retryButton: {
    alignSelf: "flex-start",
    borderRadius: 8,
    backgroundColor: color.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  retryText: { color: color.surface, fontSize: 12 },
});
