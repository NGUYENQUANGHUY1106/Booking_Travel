import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { ValidationMessage } from "@/components/control";
import { breakpoint, color, radius, semantic, space, typography } from "@/theme";
import { useTravelerStore } from "@/features/traveler/store";
import { apiClient } from "@/services/api-client";
import { AdminText } from "../dashboard/components";
import {
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPage,
  AdminRow,
  AdminSkeleton,
} from "../shared/ui";

type Bucket = {
  key: string;
  from: string;
  to: string;
  inProgress: boolean;
  newUsers: number;
  bookings: number;
  cancelled: number;
  expired: number;
  bookingValue: string;
  collectedAtProperty: string;
  collectedOnline: string;
  refunded: string;
  netCollected: string;
  cancellationRatePercent: number | null;
};
type Report = {
  dateFrom: string;
  dateTo: string;
  timezone: string;
  granularity: string;
  currency: string;
  generatedAt: string;
  definitions: Record<string, string>;
  totals: {
    newUsers: number;
    activeUsers: null;
    activeHotels: number;
    pendingHotels: number;
    hiddenApprovedHotels: number;
    suspendedHotels: number;
    bookings: number;
    cancelled: number;
    expired: number;
    cancellationRatePercent: number | null;
    bookingValue: string;
    collectedAtProperty: string;
    collectedOnline: string;
    grossCollected: string;
    refunded: string;
    netCollected: string;
    searchEvents: null;
    platformRevenue: null;
  };
  series: Bucket[];
};
const money = (value: string) =>
  `${new Intl.NumberFormat("vi-VN").format(Number(value))} ₫`;
const dateInVietnam = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
function addDays(day: string, amount: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function AnalyticsScreen() {
  const compact = useWindowDimensions().width < breakpoint.tablet;
  const session = useTravelerStore((state) => state.session);
  const today = dateInVietnam();
  const [draftFrom, setDraftFrom] = useState(addDays(today, -29));
  const [draftTo, setDraftTo] = useState(addDays(today, 1));
  const [dateFrom, setDateFrom] = useState(draftFrom);
  const [dateTo, setDateTo] = useState(draftTo);
  const [granularity, setGranularity] = useState<"DAY" | "WEEK" | "MONTH">(
    "DAY",
  );
  const [timezone, setTimezone] = useState<"Asia/Ho_Chi_Minh" | "UTC">(
    "Asia/Ho_Chi_Minh",
  );
  const [inputError, setInputError] = useState("");
  const enabled = session?.mode === "api" && session.role === "ADMIN";
  const report = useQuery({
    queryKey: [
      "admin-analytics",
      session?.mode === "api" ? session.userId : "",
      dateFrom,
      dateTo,
      granularity,
      timezone,
    ],
    queryFn: async () =>
      (
        await apiClient.get<Report>("/admin/analytics", {
          params: { dateFrom, dateTo, granularity, timezone },
        })
      ).data,
    enabled,
    retry: false,
    staleTime: 5000,
  });
  const apply = () => {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(draftFrom) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(draftTo) ||
      draftFrom >= draftTo
    ) {
      setInputError(
        "Nhập ngày dạng YYYY-MM-DD; ngày kết thúc phải sau ngày bắt đầu.",
      );
      return;
    }
    setInputError("");
    setDateFrom(draftFrom);
    setDateTo(draftTo);
  };
  const totals = report.data?.totals;
  const chart = report.data?.series ?? [];
  const max = Math.max(1, ...chart.map((row) => Math.abs(Number(row.netCollected))));
  return (
    <AdminPage
      title="Phân tích hệ thống"
      subtitle="Tài khoản, đặt phòng và giao dịch VND theo ngày phát sinh."
    >
      <AdminCard title="Khoảng báo cáo">
        <View style={styles.controls}>
          <AdminInput
            label="Từ ngày"
            value={draftFrom}
            onChangeText={setDraftFrom}
            placeholder="YYYY-MM-DD"
          />
          <AdminInput
            label="Đến trước ngày"
            value={draftTo}
            onChangeText={setDraftTo}
            placeholder="YYYY-MM-DD"
          />
        </View>
        {inputError ? (
          <ValidationMessage>{inputError}</ValidationMessage>
        ) : null}
        <View style={styles.controls}>
          {(["DAY", "WEEK", "MONTH"] as const).map((item) => (
            <AdminButton
              key={item}
              label={{ DAY: "Ngày", WEEK: "Tuần", MONTH: "Tháng" }[item]}
              selected={granularity === item}
              variant={granularity === item ? "primary" : "outline"}
              onPress={() => setGranularity(item)}
            />
          ))}
          <AdminButton
            label={timezone === "Asia/Ho_Chi_Minh" ? "Giờ Việt Nam" : "UTC"}
            variant="outline"
            onPress={() =>
              setTimezone(timezone === "UTC" ? "Asia/Ho_Chi_Minh" : "UTC")
            }
          />
          <AdminButton label="Áp dụng" onPress={apply} />
          <AdminButton
            label="Làm mới"
            variant="outline"
            onPress={() => void report.refetch()}
          />
        </View>
      </AdminCard>
      {!enabled ? (
        <AdminCard>
          <AdminText>Cần đăng nhập bằng tài khoản Admin.</AdminText>
        </AdminCard>
      ) : report.isPending ? (
        <AdminSkeleton />
      ) : report.isError ? (
        <AdminCard title="Không tải được phân tích">
          <AdminText>
            {report.error instanceof Error
              ? report.error.message
              : "Vui lòng thử lại."}
          </AdminText>
          <AdminButton
            label="Thử lại"
            onPress={() => void report.refetch()}
          />
        </AdminCard>
      ) : totals ? (
        <>
          <View style={[styles.summary, compact && styles.summaryStack]}>
          <AdminCard title="Tổng quan kỳ đã chọn" style={styles.summaryColumn}>
            <AdminRow
              title="Tài khoản mới"
              subtitle="Theo ngày tạo tài khoản"
              status={String(totals.newUsers)}
            />
            <AdminRow
              title="Booking được tạo"
              subtitle="Mỗi booking tính một lần"
              status={String(totals.bookings)}
            />
            <AdminRow
              title="Giá trị booking hợp lệ"
              subtitle="Đây không phải tiền đã thu"
              status={money(totals.bookingValue)}
            />
            <AdminRow
              title="Tỷ lệ hủy cùng cohort"
              subtitle={`${totals.cancelled} hủy/hoàn · ${totals.expired} hết hạn riêng`}
              status={
                totals.cancellationRatePercent === null
                  ? "Chưa có dữ liệu"
                  : `${totals.cancellationRatePercent}%`
              }
            />
          </AdminCard>
          <AdminCard title="Dòng tiền booking" style={styles.summaryColumn}>
            <AdminRow
              title="Khách sạn xác nhận đã thu tại quầy"
              subtitle="Tiền do khách sạn thu, không phải tiền nền tảng giữ"
              status={money(totals.collectedAtProperty)}
            />
            <AdminRow
              title="Thanh toán online đã xác thực"
              status={money(totals.collectedOnline)}
            />
            <AdminRow
              title="Tổng đã thu"
              status={money(totals.grossCollected)}
            />
            <AdminRow
              title="Hoàn tiền hoàn tất"
              status={money(totals.refunded)}
            />
            <AdminRow
              title="Dòng tiền ròng"
              subtitle="Tiền đã thu trừ tiền hoàn theo ngày giao dịch"
              status={money(totals.netCollected)}
            />
          </AdminCard>
          </View>
          <AdminCard title="Khách sạn tại thời điểm xem">
            <AdminRow
              title="Đang hoạt động"
              status={String(totals.activeHotels)}
            />
            <AdminRow
              title="Chờ duyệt"
              status={String(totals.pendingHotels)}
            />
            <AdminRow
              title="Được duyệt nhưng đang ẩn"
              status={String(totals.hiddenApprovedHotels)}
            />
            <AdminRow
              title="Bị đình chỉ"
              status={String(totals.suspendedHotels)}
            />
            <AdminText>
              Đây là trạng thái hiện tại, không phải lịch sử
              theo kỳ.
            </AdminText>
          </AdminCard>
          <AdminCard title="Dòng tiền ròng theo kỳ">
            {chart.some((row) => Number(row.netCollected) !== 0) ? (
              <>
                <AdminText style={styles.note}>VND theo kỳ. Thanh bên trái mốc 0 là dòng tiền âm.</AdminText>
                {chart.map((row) => {
                  const amount = Number(row.netCollected);
                  const magnitude = `${Math.abs(amount) / max * 100}%` as const;
                  return (
                    <View key={row.key} style={styles.chartRow}>
                      <View style={styles.chartLabel}>
                        <AdminText>{row.key}{row.inProgress ? " · Đang diễn ra" : ""}</AdminText>
                        <AdminText weight="semibold" style={[styles.amount, amount < 0 && styles.negative]}>{money(row.netCollected)}</AdminText>
                      </View>
                      <View accessible={false} style={styles.chartTrack}>
                        <View style={styles.chartLeft}>
                          {amount < 0 ? <View style={[styles.chartBar, styles.chartNegative, { width: magnitude }]} /> : null}
                        </View>
                        <View style={styles.chartRight}>
                          {amount > 0 ? <View style={[styles.chartBar, { width: magnitude }]} /> : null}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </>
            ) : (
              <AdminText>Chưa có dữ liệu giao dịch trong kỳ.</AdminText>
            )}
          </AdminCard>
          <AdminCard title="Lượt tìm kiếm">
            <AdminText>
              Chưa có dữ liệu tìm kiếm đáng tin cậy. Lịch sử
              tìm kiếm hiện lưu truy vấn gần nhất, không lưu
              từng lượt.
            </AdminText>
          </AdminCard>
          <AdminCard title="Định nghĩa và nguồn">
            <AdminText>
              Khoảng ngày [từ, đến trước), múi giờ{" "}
              {report.data.timezone}; chỉ cộng giao dịch VND. Đồng bộ
              lúc {new Date(report.data.generatedAt).toLocaleString("vi-VN")}.
            </AdminText>
            {Object.entries(report.data.definitions).map(([key, value]) => (
              <AdminRow key={key} title={key} subtitle={value} />
            ))}
          </AdminCard>
        </>
      ) : null}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: space.md },
  summary: { flexDirection: "row", gap: space.lg, alignItems: "stretch" },
  summaryStack: { flexDirection: "column" },
  summaryColumn: { flex: 1 },
  note: { ...typography.caption, color: color.muted },
  chartRow: { gap: space.xs, borderBottomWidth: 1, borderBottomColor: color.border, paddingBottom: space.sm },
  chartLabel: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: space.sm },
  amount: { color: color.primary, fontVariant: ["tabular-nums"] },
  negative: { color: color.danger },
  chartTrack: { flexDirection: "row", backgroundColor: color.surfaceSubtle, borderRadius: radius.sm },
  chartLeft: { flex: 1, alignItems: "flex-end", borderRightWidth: 1, borderRightColor: color.borderControl },
  chartRight: { flex: 1 },
  chartBar: { height: 8, borderRadius: radius.sm, backgroundColor: color.primary },
  chartNegative: { backgroundColor: semantic.danger.solid },
});
