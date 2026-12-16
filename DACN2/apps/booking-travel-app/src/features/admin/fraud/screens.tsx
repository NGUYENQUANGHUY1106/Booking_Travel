import { ControlPressable } from '@/components/control';
import { breakpoint, color, interaction, radius, risk, semantic, space, touchTarget, typography } from '@/theme';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useTravelerStore } from "@/features/traveler/store";
import { displayId } from "@/features/admin/shared/display-id";
import { AdminText } from "../dashboard/components";
import {
  AdminButton,
  AdminCard,
  AdminDecisionDialog,
  AdminInput,
  AdminPage,
  AdminRow,
  AdminSkeleton,
  openAdminDetail,
  openAdminScreen,
} from "../shared/ui";
import {
  fraudKey,
  closeFraudCase,
  linkFraudAction,
  markFraudViewed,
  previewFraudVerification,
  requestFraudVerification,
  reviewFraudFlag,
  scanFraudFlags,
  setFraudDetector,
  useFraudDetail,
  useFraudActionCandidates,
  useFraudDetectors,
  useFraudList,
  useFraudMetrics,
  useFraudSummary,
  useFraudNotices,
  useFraudRecipients,
  type VerificationPreview,
  type FraudActionCandidate,
  type FraudFlagStatus,
  type FraudList,
  type FraudNotice,
  type FraudSeverity,
  type FraudTargetType,
  getFraudEvidenceSource,
  type FraudEvidenceSource,
} from "./api";
import { useFraudRealtime } from './realtime';

const STATUS: Record<FraudFlagStatus, string> = {
  OPEN: "Cần xem",
  REVIEWED: "Đang điều tra",
  ACTIONED: "Đã áp dụng biện pháp",
  CLOSED: "Đã đóng",
  CONFIRMED: "Admin xác nhận có vấn đề",
  FALSE_POSITIVE: "Cảnh báo sai",
  INSUFFICIENT_EVIDENCE: "Không đủ bằng chứng",
  CLEARED: "Tín hiệu không còn",
};
const SEVERITY = {
  LOW: { label: "Thấp", ...risk.low },
  MEDIUM: { label: "Trung bình", ...risk.medium },
  HIGH: { label: "Cao", ...risk.high },
} satisfies Record<FraudSeverity, { label: string; text: string; surface: string }>;
const TARGET: Record<FraudTargetType, string> = { USER: "Tài khoản", PAYMENT: "Thanh toán", REVIEW: "Đánh giá" };
const NOTICE: Record<FraudNotice["status"], { label: string; tone: "info" | "success" | "danger" | "neutral" }> = {
  QUEUED: { label: "Đang chờ gửi", tone: "info" },
  SENT: { label: "Đã gửi", tone: "success" },
  FAILED: { label: "Gửi lỗi", tone: "danger" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
};
const DETECTOR: Record<string, string> = {
  BOOKING_EXIT_BURST: "Nhiều booking bị hủy hoặc hết hạn",
  PAYMENT_AMOUNT_MISMATCH: "Số tiền thanh toán không khớp booking",
  PAYMENT_RECONCILIATION: "Giao dịch cần đối soát",
  REVIEW_COPY_BURST: "Đánh giá lặp ở nhiều khách sạn",
};
const REASON: Record<string, string> = {
  BOOKING_EXIT_BURST: "Nhiều booking cùng tài khoản bị hủy hoặc hết hạn trong 24 giờ",
  PAYMENT_AMOUNT_MISMATCH: "Số tiền hoặc tiền tệ đã thu không khớp với booking",
  PAYMENT_RECONCILIATION_CASE: "Giao dịch có hồ sơ đối soát còn mở",
  REVIEW_COPY_BURST: "Nội dung đánh giá lặp tại nhiều khách sạn trong 7 ngày",
};
const FEATURE: Record<string, string> = {
  exitedBookings: "Booking hủy/hết hạn",
  cancelled: "Booking đã hủy",
  expired: "Booking hết hạn",
  windowHours: "Cửa sổ (giờ)",
  paidAmount: "Số tiền đã thu",
  expectedAmount: "Số tiền booking",
  currency: "Tiền tệ thanh toán",
  bookingCurrency: "Tiền tệ booking",
  openCases: "Case đối soát còn mở",
  matchingReviews: "Đánh giá trùng",
  distinctHotels: "Số khách sạn",
  windowDays: "Cửa sổ (ngày)",
};
const EVENT: Record<string, string> = {
  DETECTED: "Phát hiện",
  REEVALUATED: "Đánh giá lại",
  REOPENED: "Mở lại",
  CLEARED_BY_REEVALUATION: "Tín hiệu không còn",
  VIEWED: "Admin xem",
  REVIEWED: "Admin nhận điều tra",
  VERIFY_REQUESTED: "Admin yêu cầu xác minh",
  ACTION_LINKED: "Đã đối chiếu biện pháp quản trị",
  CLOSED: "Đóng hồ sơ",
  CONFIRMED: "Admin xác nhận có vấn đề",
  FALSE_POSITIVE: "Admin xác nhận cảnh báo sai",
  INSUFFICIENT_EVIDENCE: "Admin kết luận không đủ bằng chứng",
};
const time = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
const money = (value: string | null | undefined, currency = 'VND') => value === null || value === undefined
  ? 'Chưa có' : `${new Intl.NumberFormat('vi-VN').format(Number(value))} ${currency}`;
const SOURCE_FIELDS: Record<string, string> = {
  id: 'Mã bản ghi', code: 'Mã booking', userId: 'Mã khách', hotelId: 'Mã khách sạn',
  bookingId: 'Mã booking', paymentId: 'Mã thanh toán', status: 'Trạng thái',
  totalAmount: 'Tổng booking', amount: 'Số tiền', currency: 'Tiền tệ',
  paymentMethod: 'Phương thức đặt', method: 'Phương thức thu',
  reference: 'Mã đối chiếu', rating: 'Điểm đánh giá', comment: 'Nội dung đánh giá',
  reason: 'Lý do', createdAt: 'Tạo lúc', updatedAt: 'Cập nhật lúc',
  paidAt: 'Thu tiền lúc', cancelledAt: 'Hủy lúc', hiddenAt: 'Ẩn lúc', deletedAt: 'Xóa lúc',
};
const reviewError = (error: unknown) => {
  const response = (
    error as {
      response?: { status?: number; data?: { message?: string | string[] } };
    }
  )?.response;
  if (response?.status === 409)
    return "Cảnh báo đã được Admin khác xử lý. Hãy tải lại trước khi quyết định.";
  if (response?.status === 400)
    return Array.isArray(response.data?.message)
      ? response.data.message.join(". ")
      : (response.data?.message ?? "Lý do phải có 10–500 ký tự.");
  return "Không lưu được kết luận. Kiểm tra kết nối và thử lại.";
};

function Choice({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <ControlPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      aria-pressed={active}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, active && styles.selected, pressed && styles.pressed]}
    >
      <AdminText weight="semibold" style={styles.choiceText}>{label}</AdminText>
    </ControlPressable>
  );
}

function RiskLabel({ severity }: { severity: FraudSeverity }) {
  const tone = SEVERITY[severity];
  return <AdminText weight="semibold" style={[styles.badge, { color: tone.text, backgroundColor: tone.surface }]}>Mức {tone.label}</AdminText>;
}

function AlertRow({ flag }: { flag: FraudList["items"][number] }) {
  const compact = useWindowDimensions().width < breakpoint.tablet;
  return (
    <ControlPressable
      accessibilityRole="button"
      onPress={() => openAdminDetail("fraud", flag.id)}
      style={({ pressed }) => [styles.alertRow, compact && styles.alertRowCompact, pressed && styles.pressed]}
    >
      <View style={styles.alertBody}>
        <AdminText weight="semibold" style={styles.recordTitle}>{DETECTOR[flag.detectorId] ?? flag.detectorId}</AdminText>
        <AdminText>{flag.humanSummary}</AdminText>
        <AdminText style={styles.muted}>
          {TARGET[flag.targetType]} {flag.targetId}
          {flag.bookingCode ? " · Booking " + flag.bookingCode : ""}
          {flag.paymentId && flag.paymentId !== flag.targetId ? " · Thanh toán " + flag.paymentId : ""}
        </AdminText>
        <AdminText style={styles.muted}>
          {flag.customer ? "Khách " + flag.customer.name + " · " : ""}
          {flag.hotel?.name ?? "Chưa xác định một khách sạn"}
          {flag.owner ? " · Chủ " + flag.owner.name : ""}
        </AdminText>
        <AdminText style={styles.muted}>
          Phát hiện {time(flag.generatedAt)} · {flag.evidenceCount} bản ghi nguồn
        </AdminText>
        <AdminText style={styles.muted}>
          Mã {displayId(flag.id)} · {flag.readByMeAt ? "Bạn đã xem" : "Bạn chưa xem"} · {flag.assignedAdmin ? "Phụ trách · " + flag.assignedAdmin.name : "Chưa có người nhận"}
        </AdminText>
      </View>
      <View style={[styles.alertStatus, compact && styles.alertStatusCompact]}>
        <RiskLabel severity={flag.severity} />
        <AdminText weight="semibold" style={styles.score}>Ưu tiên {flag.score}/100</AdminText>
        <AdminText style={styles.muted}>{STATUS[flag.status]}</AdminText>
      </View>
    </ControlPressable>
  );
}
export function FraudFlagsScreen() {
  const queryClient = useQueryClient();
  const session = useTravelerStore((state) => state.session);
  const [status, setStatus] = useState<FraudFlagStatus | undefined>();
  const [severity, setSeverity] = useState<FraudSeverity | undefined>();
  const [targetType, setTargetType] = useState<FraudTargetType | undefined>();
  const [detectorId, setDetectorId] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [sort, setSort] = useState<'priority' | 'severity_asc' | 'severity_desc' | 'newest' | 'oldest' | 'waiting'>('priority');
  const [hotelId, setHotelId] = useState('');
  const [appliedHotelId, setAppliedHotelId] = useState('');
  const [unread, setUnread] = useState<boolean | undefined>();
  const [mine, setMine] = useState(false);
  const [hasNotice, setHasNotice] = useState<boolean | undefined>();
  const { connected, changeCount } = useFraudRealtime();
  const [acknowledgedChangeCount, setAcknowledgedChangeCount] = useState(changeCount);
  const pendingChanges = Math.max(0, changeCount - acknowledgedChangeCount);
  const resetPage = () => { setPage(1); setCursors([null]); };
  const [actionError, setActionError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const flags = useFraudList({
    page,
    status,
    severity,
    targetType,
    detectorId,
    from: appliedFrom || undefined,
    to: appliedTo || undefined,
    search: appliedSearch || undefined,
    cursor: cursors[page - 1] ?? undefined,
    sort,
    hotelId: appliedHotelId || undefined,
    unread,
    assigneeId: mine && session?.mode === 'api' ? session.userId : undefined,
    hasNotice,
  });
  const metrics = useFraudMetrics();
  const summary = useFraudSummary();
  const detectors = useFraudDetectors();
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: fraudKey });
  const scan = useMutation({
    mutationFn: scanFraudFlags,
    onSuccess: () => {
      setActionError("");
      refresh();
    },
    onError: () => setActionError("Không quét được dữ liệu. Vui lòng thử lại."),
  });
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      setFraudDetector(id, enabled),
    onSuccess: () => {
      setActionError("");
      refresh();
    },
    onError: () => setActionError("Không cập nhật được bộ phát hiện."),
  });

  return (
    <AdminPage
      title="Cảnh báo bất thường"
      subtitle="Ưu tiên điều tra theo quy tắc và đối chiếu từng cảnh báo với bản ghi nguồn."
      trailing={session?.mode === "api" ? <AdminButton label="Làm mới dữ liệu" variant="outline" onPress={refresh} /> : undefined}
    >
      {session?.mode !== "api" ? (
        <AdminCard>
          <AdminText>
            Đăng nhập tài khoản Admin thật để xem dữ liệu cảnh báo.
          </AdminText>
        </AdminCard>
      ) : (
        <>
          <AdminCard title="Hàng đợi điều tra">
            {summary.isError ? <AdminText accessibilityRole="alert" style={styles.error}>Không tải được số liệu hàng đợi.</AdminText> : null}
            {summary.isPending ? <ActivityIndicator accessibilityLabel="Đang tải số liệu hàng đợi" color={color.primary} /> : null}
            {summary.data ? (
              <View style={styles.metrics}>
                {[
                  ["Bạn chưa xem", summary.data.unread],
                  ["Cần điều tra", summary.data.needsInvestigation],
                  ["Đang xử lý", summary.data.inReview],
                  ["Đã kết luận", summary.data.concluded],
                ].map(([label, value]) => (
                  <View key={label} style={styles.metric}>
                    <AdminText style={styles.muted}>{label}</AdminText>
                    <AdminText weight="semibold" style={styles.metricValue}>{value}</AdminText>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.connection}>
              <View style={[styles.dot, !connected && styles.dotDisconnected]} />
              <AdminText style={styles.muted}>{connected ? "Đang nhận cập nhật trực tiếp" : "Mất kết nối trực tiếp · Kiểm tra lại mỗi 15 giây"}</AdminText>
            </View>
            {summary.data?.lastUpdatedAt ? <AdminText style={styles.muted}>Thay đổi cuối {time(summary.data.lastUpdatedAt)}</AdminText> : null}
            {flags.data?.snapshotAt ? <AdminText style={styles.muted}>Danh sách cập nhật lúc {time(flags.data.snapshotAt)}</AdminText> : null}
          </AdminCard>
          {pendingChanges > 0 ? <AdminCard tone="blue">
            <AdminText accessibilityLiveRegion="polite">Có {pendingChanges} cập nhật mới cho danh sách cảnh báo.</AdminText>
            <AdminButton label="Tải danh sách mới" style={styles.action} onPress={() => { resetPage(); setAcknowledgedChangeCount(changeCount); void flags.refetch(); }} />
          </AdminCard> : null}
          <AdminCard title="Tìm kiếm và lọc">
            <AdminButton label={showFilters ? "Ẩn bộ lọc nâng cao" : "Mở bộ lọc nâng cao"} variant="outline" selected={showFilters} style={styles.action} onPress={() => setShowFilters(!showFilters)} />
            {showFilters ? <>
            <AdminText weight="semibold" style={styles.muted}>Trạng thái xử lý</AdminText>
            <View style={styles.controls}>
              {(
                [
                  undefined,
                  "OPEN",
                  "REVIEWED",
                  "CONFIRMED",
                  "FALSE_POSITIVE",
                  "INSUFFICIENT_EVIDENCE",
                  "CLEARED",
                  "ACTIONED",
                  "CLOSED",
                ] as const
              ).map((value) => (
                <Choice
                  key={value ?? "ALL"}
                  label={value ? STATUS[value] : "Tất cả"}
                  active={status === value}
                  onPress={() => {
                    setStatus(value);
                    resetPage();
                  }}
                />
              ))}
            </View>
            <View style={styles.controls}>
              {([undefined, "HIGH", "MEDIUM", "LOW"] as const).map((value) => (
                <Choice
                  key={value ?? "ALL"}
                  label={value ? "Mức " + SEVERITY[value].label : "Mọi mức"}
                  active={severity === value}
                  onPress={() => {
                    setSeverity(value);
                    resetPage();
                  }}
                />
              ))}
            </View>
            <View style={styles.controls}>
              {([undefined, "USER", "PAYMENT", "REVIEW"] as const).map(
                (value) => (
                  <Choice
                    key={value ?? "ALL"}
                    label={
                      value
                        ? {
                            USER: "Tài khoản",
                            PAYMENT: "Thanh toán",
                            REVIEW: "Đánh giá",
                          }[value]
                        : "Mọi đối tượng"
                    }
                    active={targetType === value}
                    onPress={() => {
                      setTargetType(value);
                      resetPage();
                    }}
                  />
                ),
              )}
            </View>
            <View style={styles.controls}>
              <Choice
                label="Mọi quy tắc"
                active={!detectorId}
                onPress={() => {
                  setDetectorId(undefined);
                  resetPage();
                }}
              />
              {Object.keys(DETECTOR).map((id) => (
                <Choice
                  key={id}
                  label={DETECTOR[id]}
                  active={detectorId === id}
                  onPress={() => {
                    setDetectorId(id);
                    resetPage();
                  }}
                />
              ))}
            </View>
            <View style={styles.controls}>
              {([
                ['priority', 'Ưu tiên xử lý'],
                ['severity_asc', 'Mức độ tăng dần: Thấp → Cao'],
                ['severity_desc', 'Mức độ giảm dần: Cao → Thấp'],
                ['newest', 'Mới nhất'],
                ['oldest', 'Cũ nhất'],
                ['waiting', 'Đợi lâu nhất'],
              ] as const).map(([value, label]) => <Choice key={value} label={label} active={sort === value} onPress={() => { setSort(value); resetPage(); }} />)}
            </View>
            <View style={styles.controls}>
              <Choice label="Mọi trạng thái đọc" active={unread === undefined} onPress={() => { setUnread(undefined); resetPage(); }} />
              <Choice label="Tôi chưa xem" active={unread === true} onPress={() => { setUnread(true); resetPage(); }} />
              <Choice label="Tôi đã xem" active={unread === false} onPress={() => { setUnread(false); resetPage(); }} />
            </View>
            <View style={styles.controls}>
              <Choice label="Mọi người phụ trách" active={!mine} onPress={() => { setMine(false); resetPage(); }} />
              <Choice label="Tôi phụ trách" active={mine} onPress={() => { setMine(true); resetPage(); }} />
              <Choice label="Mọi thông báo" active={hasNotice === undefined} onPress={() => { setHasNotice(undefined); resetPage(); }} />
              <Choice label="Có thông báo" active={hasNotice === true} onPress={() => { setHasNotice(true); resetPage(); }} />
              <Choice label="Chưa có thông báo" active={hasNotice === false} onPress={() => { setHasNotice(false); resetPage(); }} />
            </View>
            <View style={styles.controls}>
              <AdminInput label="Mã khách sạn" value={hotelId} onChangeText={setHotelId} placeholder="Nhập mã khách sạn" />
              <AdminInput
                label="Từ ngày (YYYY-MM-DD)"
                value={from}
                onChangeText={setFrom}
                placeholder="2026-12-01"
              />
              <AdminInput
                label="Đến ngày (YYYY-MM-DD)"
                value={to}
                onChangeText={setTo}
                placeholder="2026-12-31"
              />
            </View>
            </> : null}
            <View style={styles.controls}>
              <AdminInput
                label="Mã người dùng, booking hoặc payment"
                value={search}
                onChangeText={setSearch}
                placeholder="Nhập mã cần tìm"
              />
              <AdminButton
                label="Tìm kiếm"
                onPress={() => {
                  setAppliedSearch(search.trim());
                  setAppliedFrom(from.trim());
                  setAppliedTo(to.trim());
                  setAppliedHotelId(hotelId.trim());
                  resetPage();
                }}
              />
            </View>
          </AdminCard>
          {flags.isPending ? (
            <AdminSkeleton />
          ) : flags.isError ? (
            <AdminCard tone="red">
              <AdminText accessibilityRole="alert">Không tải được danh sách cảnh báo. Kiểm tra quyền truy cập hoặc kết nối.</AdminText>
              <AdminButton
                label="Thử lại"
                onPress={() => void flags.refetch()}
              />
            </AdminCard>
          ) : flags.data?.items.length === 0 ? (
            <AdminCard>
              <AdminText>{appliedSearch || appliedHotelId || appliedFrom || appliedTo || status || severity || targetType || detectorId || unread !== undefined || mine || hasNotice !== undefined ? 'Không có cảnh báo khớp bộ lọc hiện tại.' : 'Chưa có cảnh báo bất thường.'}</AdminText>
            </AdminCard>
          ) : (
            <AdminCard
              title={`Danh sách cảnh báo · ${flags.data?.total ?? 0} kết quả`}
            >
              {flags.data?.items.map((flag) => <AlertRow key={flag.id} flag={flag} />)}
              <View
                style={{
                  flexDirection: "row",
                  gap: 8,
                  alignItems: "center",
                  justifyContent: "flex-end",
                  flexWrap: "wrap",
                }}
              >
                <AdminText>
                  Trang {page}/
                  {Math.max(
                    1,
                    Math.ceil(
                      (flags.data?.total ?? 0) / (flags.data?.limit ?? 20),
                    ),
                  )}
                </AdminText>
                <AdminButton
                  label="Trước"
                  variant="outline"
                  disabled={page <= 1}
                  onPress={() => setPage(page - 1)}
                />
                <AdminButton
                  label="Sau"
                  variant="outline"
                  disabled={!flags.data?.nextCursor}
                  onPress={() => {
                    if (!flags.data?.nextCursor) return;
                    setCursors((current) => [...current.slice(0, page), flags.data!.nextCursor]);
                    setPage(page + 1);
                  }}
                />
              </View>
            </AdminCard>
          )}
          <AdminCard title="Bộ phát hiện và kết quả quét">
            <AdminText>
              Nguồn phát hiện · Quy tắc trên dữ liệu đặt phòng, thanh toán và đánh giá.
            </AdminText>
            {scan.isError ? <AdminText accessibilityRole="alert" style={styles.error}>{actionError}</AdminText> : null}
            {metrics.isError ? <AdminText accessibilityRole="alert" style={styles.error}>Không tải được kết quả quét.</AdminText> : null}
            <AdminText>
              Cảnh báo đã ghi:{" "}
              {metrics.data
                ? metrics.data.byStatus.reduce(
                    (sum, item) => sum + item._count.id,
                    0,
                  )
                : "—"}
            </AdminText>
            {metrics.data?.lastScan ? (
              <AdminText>
                Lần quét cuối: {time(metrics.data.lastScan.finishedAt)} ·{" "}
                {metrics.data.lastScan.status === "SUCCESS"
                  ? "Thành công"
                  : `Lỗi ${metrics.data.lastScan.errorCode ?? ""}`}
              </AdminText>
            ) : (
              metrics.data ? <AdminText>Chưa có lần quét nào.</AdminText> : null
            )}
            {metrics.data ? (
              <AdminText>
                Lần quét lỗi trong 24 giờ: {metrics.data.failedScans24h}
              </AdminText>
            ) : null}
            {metrics.data ? (
              <AdminText>
                Thông báo đang chờ: {metrics.data.byNoticeStatus.find((item) => item.status === "QUEUED")?._count.id ?? 0} · Gửi lỗi: {metrics.data.byNoticeStatus.find((item) => item.status === "FAILED")?._count.id ?? 0}
              </AdminText>
            ) : null}
            {metrics.data?.confirmedRate !== null &&
            metrics.data?.confirmedRate !== undefined ? (
              <AdminText>
                Tỷ lệ xác nhận: {Math.round(metrics.data.confirmedRate * 100)}%
                · Cảnh báo sai:{" "}
                {metrics.data.falsePositiveRate === null ? "—" : Math.round(metrics.data.falsePositiveRate * 100) + "%"} ·
                Thời gian xử lý trung bình:{" "}
                {metrics.data.averageReviewHours?.toFixed(1) ?? "—"} giờ
              </AdminText>
            ) : (
              metrics.data ? <AdminText>Chưa có kết luận để tính tỷ lệ.</AdminText> : null
            )}
            <AdminButton
              label={scan.isPending ? "Đang quét..." : "Kiểm tra dữ liệu mới"}
              disabled={scan.isPending}
              onPress={() => scan.mutate()}
              style={{ alignSelf: "flex-start" }}
            />
          </AdminCard>
          <AdminCard title="Quản lý quy tắc">
            {toggle.isError ? <AdminText accessibilityRole="alert" style={styles.error}>{actionError}</AdminText> : null}
            {detectors.isPending ? <ActivityIndicator accessibilityLabel="Đang tải quy tắc" color={color.primary} /> : null}
            {detectors.isError ? (
              <AdminText accessibilityRole="alert">Không tải được cấu hình bộ phát hiện.</AdminText>
            ) : (
              detectors.data?.map((item) => (
                <View
                  key={item.id}
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <AdminText>
                    {DETECTOR[item.id] ?? item.id} · v{item.ruleVersion} · {item.enabled ? 'Đang bật' : 'Đã tạm dừng'}
                  </AdminText>
                  <AdminButton
                    label={item.enabled ? "Tạm dừng" : "Bật"}
                    variant="outline"
                    disabled={toggle.isPending}
                    onPress={() =>
                      toggle.mutate({ id: item.id, enabled: !item.enabled })
                    }
                  />
                </View>
              ))
            )}
          </AdminCard>
        </>
      )}
    </AdminPage>
  );
}

export function FraudDetailScreen({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const detail = useFraudDetail(id);
  const { latest, reconnectCount } = useFraudRealtime();
  const [acknowledgedEventId, setAcknowledgedEventId] = useState<string | null>(null);
  const [acknowledgedReconnect, setAcknowledgedReconnect] = useState(1);
  const [source, setSource] = useState<FraudEvidenceSource | null>(null);
  const sourceQuery = useMutation({
    mutationFn: (evidenceId: string) => getFraudEvidenceSource(id, evidenceId),
    onSuccess: (value) => { setSource(value); setActionError(''); },
    onError: () => setActionError('Không mở được bản ghi nguồn; kiểm tra quyền hoặc kết nối.'),
  });
  const hasNewData = (latest?.caseId === id && latest.eventId !== acknowledgedEventId && latest.version > (detail.data?.revision ?? 0)) || (reconnectCount > 1 && reconnectCount !== acknowledgedReconnect);
  const recipients = useFraudRecipients(id);
  const notices = useFraudNotices(id);
  const candidates = useFraudActionCandidates(id);
  const [actionCandidate, setActionCandidate] = useState<FraudActionCandidate | null>(null);
  const [closing, setClosing] = useState(false);
  const [recipientId, setRecipientId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [verificationPreview, setVerificationPreview] = useState<VerificationPreview | null>(null);
  const [decision, setDecision] = useState<
    "REVIEWED" | "CONFIRMED" | "FALSE_POSITIVE" | "INSUFFICIENT_EVIDENCE" | null
  >(null);
  const [actionError, setActionError] = useState("");
  const viewed = useMutation({
    mutationFn: () => markFraudViewed(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fraudKey }),
    onError: (error) => setActionError(reviewError(error)),
  });
  const preview = useMutation({
    mutationFn: () => previewFraudVerification(id, recipientId, purpose, detail.data!.revision),
    onSuccess: (value) => { setVerificationPreview(value); setActionError(""); },
    onError: (error) => setActionError(reviewError(error)),
  });
  const sendVerification = useMutation({
    mutationFn: () => requestFraudVerification(id, recipientId, purpose, detail.data!.revision),
    onSuccess: () => {
      setVerificationPreview(null);
      setPurpose("");
      setActionError("");
      void queryClient.invalidateQueries({ queryKey: fraudKey });
    },
    onError: (error) => {
      setVerificationPreview(null);
      setActionError(reviewError(error));
      void detail.refetch();
    },
  });
  const linkAction = useMutation({
    mutationFn: (candidate: FraudActionCandidate) => linkFraudAction(id, candidate, detail.data!.revision),
    onSuccess: () => { setActionCandidate(null); setActionError(""); void queryClient.invalidateQueries({ queryKey: fraudKey }); },
    onError: (error) => { setActionCandidate(null); setActionError(reviewError(error)); void detail.refetch(); },
  });
  const closeCase = useMutation({
    mutationFn: (reason: string) => closeFraudCase(id, reason, detail.data!.revision),
    onSuccess: () => { setClosing(false); setActionError(""); void queryClient.invalidateQueries({ queryKey: fraudKey }); },
    onError: (error) => { setClosing(false); setActionError(reviewError(error)); void detail.refetch(); },
  });
  const review = useMutation({
    mutationFn: ({
      status,
      reason,
    }: {
      status: "REVIEWED" | "CONFIRMED" | "FALSE_POSITIVE" | "INSUFFICIENT_EVIDENCE";
      reason: string;
    }) => reviewFraudFlag(id, status, reason, detail.data!.revision),
    onSuccess: () => {
      setDecision(null);
      setActionError("");
      void queryClient.invalidateQueries({ queryKey: fraudKey });
    },
    onError: (error) => {
      setDecision(null);
      setActionError(reviewError(error));
      if (
        (error as { response?: { status?: number } })?.response?.status === 409
      )
        void detail.refetch();
    },
  });
  const flag = detail.data;
  const session = useTravelerStore((state) => state.session);
  return (
    <AdminPage
      title="Chi tiết cảnh báo"
      subtitle={flag ? "Mã hồ sơ " + flag.id : undefined}
      trailing={<AdminButton label="Về danh sách" variant="outline" onPress={() => openAdminScreen("fraud")} />}
    >
      {hasNewData ? <AdminCard tone="blue">
        <AdminText accessibilityLiveRegion="polite">Có bản cập nhật cho hồ sơ hoặc kết nối vừa khôi phục. Tải lại khi bạn đã đọc xong.</AdminText>
        <AdminButton label="Tải lại hồ sơ" onPress={() => { void detail.refetch().then(() => { setAcknowledgedEventId(latest?.eventId ?? null); setAcknowledgedReconnect(reconnectCount); setSource(null); }); }} />
      </AdminCard> : null}
      {session?.mode !== "api" ? (
        <AdminCard><AdminText>Đăng nhập tài khoản Admin để xem hồ sơ cảnh báo.</AdminText></AdminCard>
      ) : detail.isPending ? (
        <AdminSkeleton />
      ) : detail.isError || !flag ? (
        <AdminCard tone="red">
          <AdminText>
            Không tải được cảnh báo hoặc bạn không có quyền xem.
          </AdminText>
          <AdminButton label="Thử lại" onPress={() => void detail.refetch()} />
        </AdminCard>
      ) : (
        <>
          <AdminCard title={DETECTOR[flag.detectorId] ?? flag.detectorId}>
            <View style={styles.metrics}>
              <View style={styles.metric}>
                <AdminText style={styles.muted}>Điểm ưu tiên điều tra</AdminText>
                <AdminText weight="semibold" style={styles.metricValue}>{flag.score}/100</AdminText>
                <RiskLabel severity={flag.severity} />
              </View>
              <View style={styles.metric}>
                <AdminText style={styles.muted}>Trạng thái xử lý</AdminText>
                <AdminText weight="semibold">{STATUS[flag.status]}</AdminText>
                <AdminText style={styles.muted}>{flag.viewedByMe ? "Bạn đã xem" : "Bạn chưa xem"}</AdminText>
              </View>
            </View>
            <AdminRow title="Đối tượng" subtitle={TARGET[flag.targetType] + " · " + flag.targetId} />
            <AdminRow title="Nguồn phát hiện" subtitle={flag.detectorId + " · Phiên bản " + flag.ruleVersion} />
            <AdminRow title="Phát hiện lúc" status={time(flag.generatedAt)} />
            <AdminRow title="Dữ liệu đến" status={time(flag.dataAsOf)} />
            <AdminRow title="Đánh giá gần nhất" status={time(flag.lastEvaluatedAt)} />
            {flag.assigneeId ? <AdminRow title="Admin phụ trách" subtitle={flag.assigneeId} status={flag.claimedAt ? time(flag.claimedAt) : undefined} /> : null}
            <AdminText style={styles.muted}>Điểm từ quy tắc dùng để ưu tiên điều tra. Mọi kết luận cần đối chiếu bản ghi nguồn.</AdminText>
          </AdminCard>
          <AdminCard title="Khách và người liên quan giao dịch">
            {flag.parties.customer ? <>
              <AdminText>{flag.parties.customer.fullName} · {displayId(flag.parties.customer.id)} · Tài khoản {flag.parties.customer.status}</AdminText>
              <AdminButton label="Mở hồ sơ khách" variant="outline" onPress={() => openAdminDetail('users', flag.parties.customer!.id)} />
            </> : <AdminText>Chưa xác định khách từ bản ghi nguồn.</AdminText>}
            {flag.parties.payer && flag.parties.payer.id !== flag.parties.customer?.id ? <AdminText>Người gắn với thanh toán: {flag.parties.payer.fullName} · {displayId(flag.parties.payer.id)}. Chưa khẳng định đây là người thực trả.</AdminText> : null}
          </AdminCard>
          <AdminCard title="Khách sạn và chủ sở hữu">
            {flag.parties.hotel ? <>
              <AdminText>{flag.parties.hotel.name}</AdminText>
              <AdminButton label="Mở hồ sơ khách sạn" variant="outline" onPress={() => openAdminDetail('hotels', flag.parties.hotel!.id)} />
              {flag.parties.owner ? <>
                <AdminText>Chủ hiện tại: {flag.parties.owner.fullName} · {displayId(flag.parties.owner.id)}</AdminText>
                <AdminButton label="Mở hồ sơ chủ" variant="outline" onPress={() => openAdminDetail('users', flag.parties.owner!.id)} />
              </> : <AdminText>Chưa xác định chủ hiện tại.</AdminText>}
            </> : <AdminText>Không áp dụng: case này không gắn với một khách sạn duy nhất.</AdminText>}
            <AdminText>{flag.parties.ownershipBasis}</AdminText>
          </AdminCard>
          <AdminCard title="Booking, thanh toán và đối soát">
            {flag.transaction.booking ? <>
              <AdminText>Booking {flag.transaction.booking.code} · {flag.transaction.booking.status} · Giá đã chốt {money(flag.transaction.booking.totalAmount, flag.transaction.booking.currency)} · {flag.transaction.booking.paymentMethod}</AdminText>
              <AdminButton label="Mở booking nguồn" variant="outline" onPress={() => openAdminDetail('bookings', flag.transaction.booking!.id)} />
            </> : <AdminText>Không có booking liên kết trực tiếp với case này.</AdminText>}
            {flag.transaction.payment ? <>
              <AdminText>Payment {displayId(flag.transaction.payment.id)} · {flag.transaction.payment.status} · Ghi nhận {money(flag.transaction.payment.amount, flag.transaction.payment.currency)} · Cập nhật {time(flag.transaction.payment.updatedAt)}</AdminText>
              <AdminButton label="Mở giao dịch nguồn" variant="outline" onPress={() => openAdminDetail('payments', flag.transaction.payment!.id)} />
              {flag.detectorId === 'PAYMENT_AMOUNT_MISMATCH' && flag.transaction.booking ? <AdminText>Chênh lệch theo dữ liệu hiện tại: {money(String(Number(flag.transaction.payment.amount) - Number(flag.transaction.booking.totalAmount)), flag.transaction.payment.currency)}. Số ghi lúc phát hiện nằm ở mục Lý do và số liệu; kiểm tra nguồn trước khi kết luận.</AdminText> : null}
              {flag.transaction.payment.status === 'PENDING' && flag.transaction.booking?.paymentMethod === 'PAY_AT_HOTEL' ? <AdminText>Chờ thu tại khách sạn là trạng thái bình thường; riêng trạng thái này không chứng minh sai phạm.</AdminText> : null}
            </> : <AdminText>Không có payment liên kết trực tiếp với case này.</AdminText>}
            {flag.transaction.refunds.map((refund) => <AdminRow key={refund.id} title={`Hoàn tiền ${displayId(refund.id)} · ${refund.status}`} subtitle={money(refund.amount, refund.currency)} onPress={() => openAdminDetail('refunds', refund.id)} />)}
          </AdminCard>
          <AdminCard title="Lý do phát hiện">
            {flag.reasonCodes.map((code) => (
              <AdminText key={code} weight="semibold">{REASON[code] ?? code}</AdminText>
            ))}
            <AdminText>
              Khoảng dữ liệu xét: {time(flag.windowStart)} –{" "}
              {time(flag.windowEnd)}
            </AdminText>
            {Object.entries(flag.featureSummary)
              .filter(([key]) => key !== "contentHash")
              .map(([key, value]) => (
                <AdminRow key={key} title={FEATURE[key] ?? key} status={String(value)} />
              ))}
          </AdminCard>
          <AdminCard title="Bằng chứng cần đối chiếu">
            {!flag.sourceAvailable ? (
              <AdminText style={styles.error}>
                Một phần dữ liệu nguồn không còn truy cập được. Không kết luận
                chỉ từ cảnh báo này.
              </AdminText>
            ) : null}
            {flag.missingEvidence?.map((ref) => (
              <AdminText
                key={`${ref.entityType}:${ref.entityId}`}
                style={styles.error}
              >
                Không tìm thấy {ref.entityType} · {ref.entityId}
              </AdminText>
            ))}
            {flag.currentEvidence.length === 0 ? <AdminText>Chưa có chứng cứ nguồn có cấu trúc. Không xác nhận case chỉ dựa vào tóm tắt.</AdminText> : null}
            {flag.currentEvidence.map((ref) => (
              <AdminRow
                key={ref.id}
                title={`${REASON[ref.reasonCode] ?? ref.reasonCode} · ${ref.sourceType} ${ref.sourceId}`}
                subtitle={`Nguồn ${ref.sourceField ?? ref.sourceType} · Sự kiện ${ref.sourceEventId ?? 'không có mã riêng'} · Xảy ra ${time(ref.occurredAt)} · Thu thập ${time(ref.collectedAt)} · Quy tắc v${flag.ruleVersion}. Bấm để mở bản ghi.`}
                onPress={() => sourceQuery.mutate(ref.id)}
              />
            ))}
            {sourceQuery.isPending ? <AdminText accessibilityLiveRegion="polite">Đang mở bản ghi nguồn…</AdminText> : null}
            {source ? <AdminCard tone={source.state === 'AVAILABLE' ? 'blue' : 'red'} title={`Bản ghi nguồn ${source.sourceType} · ${source.sourceId}`}>
              {source.state === 'MISSING' ? <AdminText>Nguồn đã mất hoặc không còn truy cập được; không thể dùng làm căn cứ kết luận.</AdminText> : Object.entries(source.record ?? {}).map(([key, value]) => <AdminText key={key}>{SOURCE_FIELDS[key] ?? key}: {value === null ? 'Không có' : key === 'amount' || key === 'totalAmount' ? money(String(value), String(source.record?.currency ?? 'VND')) : key.endsWith('At') ? time(String(value)) : String(value)}</AdminText>)}
              {source.sourceType === 'BOOKING' ? <AdminButton label="Mở trang booking" variant="outline" onPress={() => openAdminDetail('bookings', source.sourceId)} /> : null}
              {source.sourceType === 'PAYMENT' ? <AdminButton label="Mở trang thanh toán" variant="outline" onPress={() => openAdminDetail('payments', source.sourceId)} /> : null}
              {source.sourceType === 'REVIEW' ? <AdminButton label="Mở trang đánh giá" variant="outline" onPress={() => openAdminScreen('reviews', source.sourceId)} /> : null}
              <AdminButton label="Đóng bản ghi nguồn" variant="outline" onPress={() => setSource(null)} />
            </AdminCard> : null}
            {flag.paymentId ? (
              <AdminButton
                label="Mở thanh toán để xác minh"
                variant="outline"
                onPress={() => openAdminDetail("payments", flag.paymentId!)}
              />
            ) : null}
            {flag.bookingId ? (
              <AdminButton
                label="Mở booking để xác minh"
                variant="outline"
                onPress={() => openAdminDetail("bookings", flag.bookingId!)}
              />
            ) : null}
            {flag.targetType === "USER" ? (
              <AdminButton
                label="Mở tài khoản để xác minh"
                variant="outline"
                onPress={() => openAdminDetail("users", flag.targetId)}
              />
            ) : null}
          </AdminCard>
          <AdminCard title="Kết luận và thao tác điều tra">
            {flag.conclusion ? (
              <AdminText>{flag.conclusion}</AdminText>
            ) : (
              <AdminText>
                Chưa có kết luận. Cần kiểm tra nguồn giao dịch độc lập.
              </AdminText>
            )}
            {flag.reviewedAt ? (
              <AdminText>
                Người xử lý: {flag.reviewerId} · {time(flag.reviewedAt)}
              </AdminText>
            ) : null}
            {flag.status === "OPEN" || flag.status === "REVIEWED" ? (
              <View style={styles.controls}>
                {!flag.viewedByMe ? (
                  <AdminButton
                    label="Đánh dấu đã xem"
                    variant="outline"
                    disabled={viewed.isPending}
                    onPress={() => viewed.mutate()}
                  />
                ) : null}
                {flag.status === "OPEN" ? (
                  <AdminButton label="Nhận điều tra" variant="outline" onPress={() => setDecision("REVIEWED")} />
                ) : null}
                <AdminButton
                  label="Xác nhận có vấn đề"
                  onPress={() => setDecision("CONFIRMED")}
                />
                <AdminButton
                  label="Cảnh báo sai"
                  variant="outline"
                  onPress={() => setDecision("FALSE_POSITIVE")}
                />
                <AdminButton label="Không đủ bằng chứng" variant="outline" onPress={() => setDecision('INSUFFICIENT_EVIDENCE')} />
              </View>
            ) : null}
            {actionError ? (
              <AdminText accessibilityRole="alert" style={styles.error}>{actionError}</AdminText>
            ) : null}
          </AdminCard>
          <AdminCard title="Thông báo và yêu cầu xác minh">
            <AdminText>Chỉ Admin được xem hồ sơ cảnh báo. Khách và Chủ chỉ nhận yêu cầu xác minh trung tính khi bạn xác nhận gửi.</AdminText>
            {recipients.isPending ? <AdminText>Đang kiểm tra người nhận...</AdminText> : null}
            {recipients.isError ? <><AdminText accessibilityRole="alert">Không tải được người nhận.</AdminText><AdminButton label="Thử lại danh sách người nhận" variant="outline" onPress={() => void recipients.refetch()} /></> : null}
            {recipients.data?.length === 0 ? <AdminText>Không có người nhận hợp lệ.</AdminText> : null}
            <View style={styles.controls}>
              {recipients.data?.map((person) => (
                <Choice
                  key={person.id}
                  label={`${person.kind === "OWNER" ? "Chủ" : "Khách"}: ${person.fullName}`}
                  active={recipientId === person.id}
                  onPress={() => { setRecipientId(person.id); setVerificationPreview(null); }}
                />
              ))}
            </View>
            <AdminInput
              label="Lý do nội bộ khi liên hệ"
              value={purpose}
              onChangeText={(value) => { setPurpose(value); setVerificationPreview(null); }}
              placeholder="Ghi mục đích xác minh (không gửi nội dung này cho khách)"
            />
            <AdminButton
              label="Xem trước yêu cầu xác minh"
              variant="outline"
              disabled={!recipientId || purpose.trim().length < 10 || preview.isPending || flag.status === "FALSE_POSITIVE" || flag.status === "INSUFFICIENT_EVIDENCE" || flag.status === "CLOSED"}
              onPress={() => preview.mutate()}
            />
            {verificationPreview ? (
              <AdminCard tone="blue" title="Xác nhận nội dung sẽ gửi">
                <AdminText>Người nhận: {verificationPreview.recipientName} · {verificationPreview.kind === "OWNER" ? "Chủ khách sạn" : "Khách"}</AdminText>
                <AdminText>Kênh: Thông báo trong ứng dụng</AdminText>
                <AdminText>{verificationPreview.title}</AdminText>
                <AdminText>{verificationPreview.body}</AdminText>
                <AdminButton
                  label={sendVerification.isPending ? "Đang gửi..." : "Xác nhận gửi yêu cầu"}
                  disabled={sendVerification.isPending}
                  onPress={() => sendVerification.mutate()}
                />
                <AdminButton label="Hủy" variant="outline" onPress={() => setVerificationPreview(null)} />
              </AdminCard>
            ) : null}
            <AdminText weight="semibold">Lịch sử thông báo</AdminText>
            {notices.isPending ? <AdminText>Đang tải lịch sử...</AdminText> : null}
            {notices.isError ? <AdminButton label="Thử lại" variant="outline" onPress={() => void notices.refetch()} /> : null}
            {notices.data?.length === 0 ? <AdminText>Chưa gửi thông báo nào.</AdminText> : null}
            {notices.data?.map((notice) => (
              <AdminRow
                key={notice.id}
                title={`${notice.eventType === "FRAUD_ADMIN_ALERT" ? "Cảnh báo nội bộ" : notice.eventType === "FRAUD_VERIFY_REQUEST" ? "Yêu cầu xác minh" : "Cập nhật kết quả"}`}
                subtitle={["Người nhận " + notice.recipientId, "Tạo " + time(notice.createdAt), notice.sentAt && "Gửi " + time(notice.sentAt), notice.failedAt && "Lỗi lúc " + time(notice.failedAt), notice.errorCode].filter(Boolean).join(" · ")}
                status={NOTICE[notice.status].label}
                tone={NOTICE[notice.status].tone}
              />
            ))}
          </AdminCard>
          <AdminCard title="Biện pháp xử lý">
            <AdminText>Xác nhận tín hiệu không tự thay đổi tài khoản, booking, thanh toán hoặc khách sạn. Mở quy trình quản trị tương ứng để thực hiện và lưu audit riêng.</AdminText>
            {flag.targetType === "USER" ? <AdminButton label="Mở quản lý người dùng" variant="outline" onPress={() => openAdminDetail("users", flag.targetId)} /> : null}
            {flag.bookingId ? <AdminButton label="Mở giám sát booking" variant="outline" onPress={() => openAdminDetail("bookings", flag.bookingId!)} /> : null}
            {flag.paymentId ? <AdminButton label="Mở giám sát thanh toán" variant="outline" onPress={() => openAdminDetail("payments", flag.paymentId!)} /> : null}
            {flag.hotelId ? <AdminButton label="Mở quản lý khách sạn" variant="outline" onPress={() => openAdminScreen("hotels", flag.hotelId!)} /> : null}
            {flag.status === "CONFIRMED" ? (
              <>
                <AdminText weight="semibold">Biện pháp đã được ghi trong workflow gốc</AdminText>
                {candidates.isPending ? <AdminText>Đang tải lịch sử biện pháp...</AdminText> : null}
                {candidates.data?.length === 0 ? <AdminText>Chưa có biện pháp phù hợp. Thực hiện trong màn quản trị liên quan rồi quay lại đây.</AdminText> : null}
                {candidates.data?.map((candidate) => (
                  <AdminRow
                    key={candidate.id}
                    title={`${candidate.kind === "HOTEL_RESTRICTION" ? "Khách sạn" : "Review"}: ${candidate.action}`}
                    subtitle={`${time(candidate.createdAt)} · Audit ${candidate.id}`}
                    onPress={() => setActionCandidate(candidate)}
                  />
                ))}
                <AdminText>Chọn một bản ghi để đối chiếu và liên kết với hồ sơ. Thông báo tác động do workflow gốc quản lý.</AdminText>
              </>
            ) : null}
            {flag.status === "ACTIONED" || flag.status === "FALSE_POSITIVE" || flag.status === "INSUFFICIENT_EVIDENCE" ? (
              <AdminButton label="Đóng hồ sơ" variant="outline" onPress={() => setClosing(true)} />
            ) : null}
          </AdminCard>
          <AdminCard title="Lịch sử điều tra">
            {flag.events.length === 0 ? <AdminText style={styles.muted}>Chưa có sự kiện được ghi nhận.</AdminText> : null}
            {flag.events.map((event) => (
              <AdminRow
                key={event.id}
                title={EVENT[event.action] ?? event.action}
                subtitle={typeof event.detail === "object" && event.detail !== null && "reason" in event.detail && typeof event.detail.reason === "string" ? event.detail.reason : undefined}
                status={time(event.createdAt) + (event.actorId ? " · Admin " + event.actorId : "")}
              />
            ))}
          </AdminCard>
          <AdminDecisionDialog
            visible={actionCandidate !== null}
            title="Ghi nhận biện pháp đã thực hiện"
            target={actionCandidate ? `${actionCandidate.kind} · ${actionCandidate.action}` : ""}
            evidence={actionCandidate ? `Audit ${actionCandidate.id} được tạo lúc ${time(actionCandidate.createdAt)}. Chỉ liên kết nếu hành động này xử lý đúng hồ sơ.` : ""}
            confirmLabel="Liên kết biện pháp"
            auditNote="Thao tác này không thực hiện lại hành động và không gửi thêm thông báo."
            onCancel={() => setActionCandidate(null)}
            onConfirm={() => { if (actionCandidate && !linkAction.isPending) linkAction.mutate(actionCandidate); }}
          />
          <AdminDecisionDialog
            visible={closing}
            title="Đóng hồ sơ"
            target={`${DETECTOR[flag.detectorId] ?? flag.detectorId} · ${flag.targetId}`}
            evidence="Kiểm tra kết luận, biện pháp và lịch sử thông báo trước khi đóng."
            reasonRequired
            confirmLabel="Đóng hồ sơ"
            auditNote="Lý do đóng được ghi vào lịch sử hồ sơ."
            onCancel={() => setClosing(false)}
            onConfirm={(reason) => { if (!closeCase.isPending) closeCase.mutate(reason); }}
          />
          <AdminDecisionDialog
            visible={decision !== null}
            title="Ghi nhận kết luận"
            target={`${DETECTOR[flag.detectorId] ?? flag.detectorId} · ${flag.targetId}`}
            evidence="Kiểm tra booking, payment, review hoặc tài khoản nguồn trước khi xác nhận."
            reasonRequired
            confirmLabel="Lưu kết luận"
            auditNote="Kết luận được ghi vào nhật ký cảnh báo; không tự áp dụng biện pháp xử lý."
            onCancel={() => setDecision(null)}
            onConfirm={(reason) => {
              if (decision && !review.isPending) {
                setDecision(null);
                review.mutate({ status: decision, reason });
              }
            }}
          />
        </>
      )}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: space.sm },
  action: { alignSelf: "flex-start" },
  choice: { minHeight: touchTarget.standard, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: color.borderControl, justifyContent: "center", maxWidth: "100%" },
  selected: { backgroundColor: interaction.selected.background, borderColor: interaction.selected.border },
  pressed: { backgroundColor: interaction.hover },
  choiceText: { ...typography.caption, color: color.primary },
  alertRow: { flexDirection: "row", gap: space.lg, paddingVertical: space.lg, borderTopWidth: 1, borderTopColor: color.border },
  alertRowCompact: { flexDirection: "column", gap: space.md },
  alertBody: { flex: 1, minWidth: 0, gap: space.xs },
  alertStatus: { alignItems: "flex-end", gap: space.xs, maxWidth: "34%" },
  alertStatusCompact: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", maxWidth: "100%", gap: space.sm },
  badge: { ...typography.caption, alignSelf: "flex-start", paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.sm, overflow: "hidden" },
  score: { ...typography.caption, color: color.primary, fontVariant: ["tabular-nums"] },
  recordTitle: { ...typography.label, color: color.primary },
  muted: { ...typography.caption, color: color.muted },
  error: { ...typography.caption, color: color.danger },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  metric: { flexGrow: 1, flexBasis: 112, minWidth: 0, padding: space.md, gap: space.xs, backgroundColor: color.surfaceSubtle, borderRadius: radius.md },
  metricValue: { ...typography.title, color: color.primary, fontVariant: ["tabular-nums"] },
  connection: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: radius.round, backgroundColor: semantic.success.solid },
  dotDisconnected: { backgroundColor: semantic.warning.solid },
});
