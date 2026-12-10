import { risk } from '@/theme';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTravelerStore } from "@/features/traveler/store";
import { AdminText } from "../dashboard/components";
import {
  AdminButton,
  AdminCard,
  AdminDecisionDialog,
  AdminInput,
  AdminPage,
  AdminRow,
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
const SEVERITY_TONE = { LOW: 'risk-low', MEDIUM: 'risk-medium', HIGH: 'risk-high' } as const;
const SEVERITY_INK = { LOW: risk.low.text, MEDIUM: risk.medium.text, HIGH: risk.high.text } as const;

const SEVERITY: Record<FraudSeverity, string> = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: active ? "#2563EB" : "#D7E2EF",
        backgroundColor: active ? "#DBEAFE" : "#FFFFFF",
      }}
    >
      <AdminText
        weight="semibold"
        style={{ color: active ? "#1D4ED8" : "#475569" }}
      >
        {label}
      </AdminText>
    </Pressable>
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
      eyebrow="QUẢN TRỊ HỆ THỐNG / CẢNH BÁO AI"
      subtitle="Quy tắc chỉ ưu tiên điều tra. Admin xác minh độc lập trước mọi quyết định."
      trailing={
        flags.data ? (
          <AdminText weight="semibold" style={{ color: "#B85C14" }}>
            {flags.data.open} cần xử lý
          </AdminText>
        ) : undefined
      }
    >
      {session?.mode !== "api" ? (
        <AdminCard>
          <AdminText>
            Đăng nhập tài khoản Admin thật để xem dữ liệu cảnh báo.
          </AdminText>
        </AdminCard>
      ) : (
        <>
          <AdminCard title="Tình trạng case từ server">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
              <AdminText>Chưa xem: {summary.data?.unread ?? '—'}</AdminText>
              <AdminText>Cần điều tra: {summary.data?.needsInvestigation ?? '—'}</AdminText>
              <AdminText>Đang xử lý: {summary.data?.inReview ?? '—'}</AdminText>
              <AdminText>Đã kết luận: {summary.data?.concluded ?? '—'}</AdminText>
            </View>
            <AdminText>Badge Admin = số case chưa kết luận mà Admin này chưa xem.</AdminText>
            {summary.data?.lastUpdatedAt ? <AdminText>Thay đổi cuối {time(summary.data.lastUpdatedAt)}</AdminText> : null}
          </AdminCard>
          <AdminCard tone={connected ? 'blue' : 'yellow'}>
            <AdminText>{connected ? 'Đang nhận thay đổi mới từ server' : 'Kết nối trực tiếp gián đoạn; danh sách tự kiểm tra lại mỗi 15 giây.'}</AdminText>
            {flags.data?.snapshotAt ? <AdminText>Đồng bộ lúc {time(flags.data.snapshotAt)}</AdminText> : null}
          </AdminCard>
          {pendingChanges > 0 ? <AdminCard tone="blue">
            <AdminText>Có {pendingChanges} thay đổi cảnh báo mới. Danh sách đang đọc được giữ nguyên.</AdminText>
            <AdminButton label="Tải danh sách mới" onPress={() => { resetPage(); setAcknowledgedChangeCount(changeCount); void flags.refetch(); }} />
          </AdminCard> : null}
          <AdminCard title="Trạng thái hệ thống">
            <AdminText>
              Đang dùng quy tắc từ dữ liệu giao dịch. Chưa dùng mô hình AI hoặc
              độ tin cậy dự đoán.
            </AdminText>
            <AdminText>
              Cảnh báo đã ghi:{" "}
              {metrics.data
                ? metrics.data.byStatus.reduce(
                    (sum, item) => sum + item._count.id,
                    0,
                  )
                : "Đang tải..."}
            </AdminText>
            {metrics.data?.lastScan ? (
              <AdminText>
                Lần quét cuối: {time(metrics.data.lastScan.finishedAt)} ·{" "}
                {metrics.data.lastScan.status === "SUCCESS"
                  ? "Thành công"
                  : `Lỗi ${metrics.data.lastScan.errorCode ?? ""}`}
              </AdminText>
            ) : (
              <AdminText>Chưa có lần quét nào.</AdminText>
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
                {Math.round((metrics.data.falsePositiveRate ?? 0) * 100)}% ·
                Thời gian xử lý trung bình:{" "}
                {metrics.data.averageReviewHours?.toFixed(1) ?? "—"} giờ
              </AdminText>
            ) : (
              <AdminText>
                Chưa có kết luận Admin để đo chất lượng cảnh báo.
              </AdminText>
            )}
            <AdminButton
              label={scan.isPending ? "Đang quét..." : "Kiểm tra dữ liệu mới"}
              disabled={scan.isPending}
              onPress={() => scan.mutate()}
              style={{ alignSelf: "flex-start" }}
            />
          </AdminCard>
          <AdminCard title="Tìm kiếm và lọc">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(
                [
                  undefined,
                  "OPEN",
                  "REVIEWED",
                  "CONFIRMED",
                  "FALSE_POSITIVE",
                  "INSUFFICIENT_EVIDENCE",
                  "CLEARED",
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
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {([undefined, "HIGH", "MEDIUM", "LOW"] as const).map((value) => (
                <Choice
                  key={value ?? "ALL"}
                  label={value ? SEVERITY[value] : "Mọi mức"}
                  active={severity === value}
                  onPress={() => {
                    setSeverity(value);
                    resetPage();
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([
                ['priority', 'Ưu tiên xử lý'],
                ['severity_asc', 'Mức độ tăng dần: Thấp → Cao'],
                ['severity_desc', 'Mức độ giảm dần: Cao → Thấp'],
                ['newest', 'Mới nhất'],
                ['oldest', 'Cũ nhất'],
                ['waiting', 'Đợi lâu nhất'],
              ] as const).map(([value, label]) => <Choice key={value} label={label} active={sort === value} onPress={() => { setSort(value); resetPage(); }} />)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Choice label="Mọi trạng thái đọc" active={unread === undefined} onPress={() => { setUnread(undefined); resetPage(); }} />
              <Choice label="Tôi chưa xem" active={unread === true} onPress={() => { setUnread(true); resetPage(); }} />
              <Choice label="Tôi đã xem" active={unread === false} onPress={() => { setUnread(false); resetPage(); }} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Choice label="Mọi người phụ trách" active={!mine} onPress={() => { setMine(false); resetPage(); }} />
              <Choice label="Tôi phụ trách" active={mine} onPress={() => { setMine(true); resetPage(); }} />
              <Choice label="Mọi thông báo" active={hasNotice === undefined} onPress={() => { setHasNotice(undefined); resetPage(); }} />
              <Choice label="Có thông báo" active={hasNotice === true} onPress={() => { setHasNotice(true); resetPage(); }} />
              <Choice label="Chưa có thông báo" active={hasNotice === false} onPress={() => { setHasNotice(false); resetPage(); }} />
            </View>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "flex-end",
                gap: 8,
              }}
            >
              <AdminInput
                label="Mã người dùng, booking hoặc payment"
                value={search}
                onChangeText={setSearch}
                placeholder="Nhập mã cần tìm"
              />
              <AdminInput label="Mã khách sạn" value={hotelId} onChangeText={setHotelId} placeholder="Lọc theo hotel ID" />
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
          {actionError ? (
            <AdminCard tone="red">
              <AdminText>{actionError}</AdminText>
            </AdminCard>
          ) : null}
          {flags.isPending ? (
            <AdminCard>
              <AdminText>Đang tải cảnh báo...</AdminText>
            </AdminCard>
          ) : flags.isError ? (
            <AdminCard tone="red">
              <AdminText>Không tải được danh sách cảnh báo.</AdminText>
              <AdminButton
                label="Thử lại"
                onPress={() => void flags.refetch()}
              />
            </AdminCard>
          ) : flags.data?.items.length === 0 ? (
            <AdminCard>
              <AdminText>{appliedSearch || appliedHotelId || status || severity || targetType || detectorId || unread !== undefined || mine || hasNotice !== undefined ? 'Không có case khớp bộ lọc hiện tại.' : 'Chưa có tín hiệu nghi vấn trong dữ liệu thật.'}</AdminText>
            </AdminCard>
          ) : (
            <AdminCard
              title={`Danh sách cảnh báo · ${flags.data?.total ?? 0} kết quả`}
            >
              {flags.data?.items.map((flag) => (
                <AdminRow
                  key={flag.id}
                  title={`#${flag.id} · ${DETECTOR[flag.detectorId] ?? flag.detectorId}`}
                  subtitle={`${flag.humanSummary}\n${flag.bookingCode ? `Booking ${flag.bookingCode} · ` : ''}${flag.paymentId ? `Payment ${flag.paymentId} · ` : ''}Khách: ${flag.customer?.name ?? 'Chưa xác định'} · Khách sạn: ${flag.hotel?.name ?? 'Không áp dụng cho một khách sạn'} · Chủ: ${flag.owner?.name ?? 'Không áp dụng'}\n${flag.evidenceCount} bản ghi nguồn · Điểm ưu tiên ${flag.score}/100 · ${flag.readByMeAt ? 'Đã xem' : 'Chưa xem'} · Người xử lý: ${flag.assignedAdmin?.name ?? 'Chưa nhận'} · Phát hiện ${time(flag.generatedAt)}`}
                  status={`${SEVERITY[flag.severity]} · ${STATUS[flag.status]}`}
                  onPress={() => openAdminDetail("fraud", flag.id)}
                />
              ))}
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
          <AdminCard title="Bộ phát hiện">
            {detectors.isError ? (
              <AdminText>Không tải được cấu hình bộ phát hiện.</AdminText>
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
                    {DETECTOR[item.id] ?? item.id} · v{item.ruleVersion}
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
  return (
    <AdminPage
      title="Chi tiết cảnh báo"
      subtitle="Tín hiệu cần xác minh không phải kết luận gian lận."
    >
      <AdminButton label="← Cảnh báo AI / Danh sách" variant="outline" onPress={() => openAdminScreen('fraud')} />
      {hasNewData ? <AdminCard tone="blue">
        <AdminText>Có dữ liệu mới cho case này hoặc kết nối vừa khôi phục. Bản đang xem được giữ để bạn không mất ghi chú.</AdminText>
        <AdminButton label="Tải lại case" onPress={() => { void detail.refetch().then(() => { setAcknowledgedEventId(latest?.eventId ?? null); setAcknowledgedReconnect(reconnectCount); setSource(null); }); }} />
      </AdminCard> : null}
      {detail.isPending ? (
        <AdminCard>
          <AdminText>Đang tải cảnh báo...</AdminText>
        </AdminCard>
      ) : detail.isError || !flag ? (
        <AdminCard tone="red">
          <AdminText>
            Không tải được cảnh báo hoặc bạn không có quyền xem.
          </AdminText>
          <AdminButton label="Thử lại" onPress={() => void detail.refetch()} />
        </AdminCard>
      ) : (
        <>
          <AdminCard
            title={DETECTOR[flag.detectorId] ?? flag.detectorId}
            tone={SEVERITY_TONE[flag.severity]}
          >
            <AdminText weight="semibold">
              Case #{flag.id} · Tín hiệu nghi vấn
            </AdminText>
            <AdminText weight="semibold" style={{ color: SEVERITY_INK[flag.severity] }}>
              Điểm ưu tiên điều tra: {flag.score}/100 · Mức{" "}
              {SEVERITY[flag.severity]}
            </AdminText>
            <AdminText>Trạng thái: {STATUS[flag.status]}</AdminText>
            <AdminText>Đã xem bởi bạn: {flag.viewedByMe ? "Có" : "Chưa"}</AdminText>
            <AdminText>
              Đối tượng: {flag.targetType} · {flag.targetId}
            </AdminText>
            <AdminText>
              Quy tắc {flag.detectorId} v{flag.ruleVersion} · Phát hiện {time(flag.generatedAt)} · Dữ liệu đến {time(flag.dataAsOf)}
            </AdminText>
            <AdminText>
              Không tự khóa tài khoản, hủy booking hoặc thay đổi thanh toán.
            </AdminText>
          </AdminCard>
          <AdminCard title="Bên A · Khách liên quan">
            {flag.parties.customer ? <>
              <AdminText>{flag.parties.customer.fullName} · {flag.parties.customer.id} · Tài khoản {flag.parties.customer.status}</AdminText>
              <AdminButton label="Mở hồ sơ khách" variant="outline" onPress={() => openAdminDetail('users', flag.parties.customer!.id)} />
            </> : <AdminText>Chưa xác định khách từ bản ghi nguồn.</AdminText>}
            {flag.parties.payer && flag.parties.payer.id !== flag.parties.customer?.id ? <AdminText>Người gắn với thanh toán: {flag.parties.payer.fullName} · {flag.parties.payer.id}. Chưa khẳng định đây là người thực trả.</AdminText> : null}
          </AdminCard>
          <AdminCard title="Bên B · Khách sạn và chủ">
            {flag.parties.hotel ? <>
              <AdminText>{flag.parties.hotel.name} · {flag.parties.hotel.id}</AdminText>
              <AdminButton label="Mở hồ sơ khách sạn" variant="outline" onPress={() => openAdminDetail('hotels', flag.parties.hotel!.id)} />
              {flag.parties.owner ? <>
                <AdminText>Chủ hiện tại: {flag.parties.owner.fullName} · {flag.parties.owner.id}</AdminText>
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
              <AdminText>Payment {flag.transaction.payment.id} · {flag.transaction.payment.status} · Ghi nhận {money(flag.transaction.payment.amount, flag.transaction.payment.currency)} · Cập nhật {time(flag.transaction.payment.updatedAt)}</AdminText>
              <AdminButton label="Mở giao dịch nguồn" variant="outline" onPress={() => openAdminDetail('payments', flag.transaction.payment!.id)} />
              {flag.detectorId === 'PAYMENT_AMOUNT_MISMATCH' && flag.transaction.booking ? <AdminText>Chênh lệch theo dữ liệu hiện tại: {money(String(Number(flag.transaction.payment.amount) - Number(flag.transaction.booking.totalAmount)), flag.transaction.payment.currency)}. Số ghi lúc phát hiện nằm ở mục Lý do và số liệu; kiểm tra nguồn trước khi kết luận.</AdminText> : null}
              {flag.transaction.payment.status === 'PENDING' && flag.transaction.booking?.paymentMethod === 'PAY_AT_HOTEL' ? <AdminText>Chờ thu tại khách sạn là trạng thái bình thường; riêng trạng thái này không chứng minh sai phạm.</AdminText> : null}
            </> : <AdminText>Không có payment liên kết trực tiếp với case này.</AdminText>}
            {flag.transaction.refunds.map((refund) => <AdminRow key={refund.id} title={`Hoàn tiền ${refund.id} · ${refund.status}`} subtitle={money(refund.amount, refund.currency)} onPress={() => openAdminDetail('refunds', refund.id)} />)}
          </AdminCard>
          <AdminCard title="Lý do và số liệu">
            {flag.reasonCodes.map((code) => (
              <AdminText key={code}>{REASON[code] ?? code}</AdminText>
            ))}
            <AdminText>
              Khoảng dữ liệu xét: {time(flag.windowStart)} –{" "}
              {time(flag.windowEnd)}
            </AdminText>
            {Object.entries(flag.featureSummary)
              .filter(([key]) => key !== "contentHash")
              .map(([key, value]) => (
                <AdminText key={key}>
                  {FEATURE[key] ?? key}: {String(value)}
                </AdminText>
              ))}
          </AdminCard>
          <AdminCard title="Bằng chứng cần đối chiếu">
            {!flag.sourceAvailable ? (
              <AdminText style={{ color: "#B91C1C" }}>
                Một phần dữ liệu nguồn không còn truy cập được. Không kết luận
                chỉ từ cảnh báo này.
              </AdminText>
            ) : null}
            {flag.missingEvidence?.map((ref) => (
              <AdminText
                key={`${ref.entityType}:${ref.entityId}`}
                style={{ color: "#B91C1C" }}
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
            {sourceQuery.isPending ? <AdminText>Đang mở bản ghi nguồn...</AdminText> : null}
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
          <AdminCard title="Kết luận của Admin">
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
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
              <AdminText style={{ color: "#B91C1C" }}>{actionError}</AdminText>
            ) : null}
          </AdminCard>
          <AdminCard title="Người liên quan và thông báo">
            <AdminText>Chỉ Admin được xem hồ sơ cảnh báo. Khách và Chủ chỉ nhận yêu cầu xác minh trung tính khi bạn xác nhận gửi.</AdminText>
            {recipients.isPending ? <AdminText>Đang kiểm tra người nhận...</AdminText> : null}
            {recipients.isError ? <AdminText>Không tải được người nhận. Hãy thử lại.</AdminText> : null}
            {recipients.data?.length === 0 ? <AdminText>Không có người nhận hợp lệ.</AdminText> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
                title={`${notice.eventType === "FRAUD_ADMIN_ALERT" ? "Cảnh báo nội bộ" : notice.eventType === "FRAUD_VERIFY_REQUEST" ? "Yêu cầu xác minh" : "Cập nhật kết quả"} · ${notice.status}`}
                subtitle={`Người nhận ${notice.recipientId} · ${time(notice.createdAt)}${notice.errorCode ? ` · ${notice.errorCode}` : ""}`}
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
          <AdminCard title="Lịch sử xử lý">
            {flag.events.map((event) => (
              <AdminRow
                key={event.id}
                title={EVENT[event.action] ?? event.action}
                subtitle={`${time(event.createdAt)}${event.actorId ? ` · Admin ${event.actorId}` : ""}`}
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
