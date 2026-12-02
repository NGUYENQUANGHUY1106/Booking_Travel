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
  reviewFraudFlag,
  scanFraudFlags,
  setFraudDetector,
  useFraudDetail,
  useFraudDetectors,
  useFraudList,
  useFraudMetrics,
  type FraudFlagStatus,
  type FraudSeverity,
  type FraudTargetType,
} from "./api";

const STATUS: Record<FraudFlagStatus, string> = {
  OPEN: "Cần xem",
  REVIEWED: "Đã xem",
  CONFIRMED: "Admin xác nhận có vấn đề",
  FALSE_POSITIVE: "Cảnh báo sai",
  CLEARED: "Tín hiệu không còn",
};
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
  REVIEWED: "Admin đánh dấu đã xem",
  CONFIRMED: "Admin xác nhận có vấn đề",
  FALSE_POSITIVE: "Admin xác nhận cảnh báo sai",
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
  const [status, setStatus] = useState<FraudFlagStatus | undefined>("OPEN");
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
  });
  const metrics = useFraudMetrics();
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
            {flags.data.open} cần xem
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
                  "CLEARED",
                ] as const
              ).map((value) => (
                <Choice
                  key={value ?? "ALL"}
                  label={value ? STATUS[value] : "Tất cả"}
                  active={status === value}
                  onPress={() => {
                    setStatus(value);
                    setPage(1);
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
                    setPage(1);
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
                      setPage(1);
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
                  setPage(1);
                }}
              />
              {Object.keys(DETECTOR).map((id) => (
                <Choice
                  key={id}
                  label={DETECTOR[id]}
                  active={detectorId === id}
                  onPress={() => {
                    setDetectorId(id);
                    setPage(1);
                  }}
                />
              ))}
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
                  setPage(1);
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
              <AdminText>Chưa có cảnh báo phù hợp với bộ lọc.</AdminText>
            </AdminCard>
          ) : (
            <AdminCard
              title={`Danh sách cảnh báo · ${flags.data?.total ?? 0} kết quả`}
            >
              {flags.data?.items.map((flag) => (
                <AdminRow
                  key={flag.id}
                  title={`${DETECTOR[flag.detectorId] ?? flag.detectorId} · ${flag.score}/100`}
                  subtitle={`${flag.targetType} ${flag.targetId} · ${time(flag.generatedAt)}`}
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
                  disabled={
                    page * (flags.data?.limit ?? 20) >= (flags.data?.total ?? 0)
                  }
                  onPress={() => setPage(page + 1)}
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
  const [decision, setDecision] = useState<
    "REVIEWED" | "CONFIRMED" | "FALSE_POSITIVE" | null
  >(null);
  const [actionError, setActionError] = useState("");
  const review = useMutation({
    mutationFn: ({
      status,
      reason,
    }: {
      status: "REVIEWED" | "CONFIRMED" | "FALSE_POSITIVE";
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
            tone={flag.severity === "HIGH" ? "red" : "yellow"}
          >
            <AdminText weight="semibold">
              Điểm ưu tiên điều tra: {flag.score}/100 · Mức{" "}
              {SEVERITY[flag.severity]}
            </AdminText>
            <AdminText>Trạng thái: {STATUS[flag.status]}</AdminText>
            <AdminText>
              Đối tượng: {flag.targetType} · {flag.targetId}
            </AdminText>
            <AdminText>
              Quy tắc v{flag.ruleVersion} · Dữ liệu đến {time(flag.dataAsOf)}
            </AdminText>
            <AdminText>
              Không tự khóa tài khoản, hủy booking hoặc thay đổi thanh toán.
            </AdminText>
          </AdminCard>
          <AdminCard title="Lý do và số liệu">
            <AdminText>Mã lý do: {flag.reasonCodes.join(", ")}</AdminText>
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
            {flag.evidenceRefs.map((ref) => (
              <AdminRow
                key={`${ref.entityType}-${ref.eventId}`}
                title={`${ref.entityType} · ${ref.entityId}`}
                subtitle={`${ref.source} · ${time(ref.occurredAt)}`}
                onPress={
                  ref.entityType === "BOOKING"
                    ? () => openAdminDetail("bookings", ref.entityId)
                    : ref.entityType === "PAYMENT"
                      ? () => openAdminDetail("payments", ref.entityId)
                      : ref.entityType === "REVIEW"
                        ? () => openAdminScreen("reviews", ref.entityId)
                        : undefined
                }
              />
            ))}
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
                {flag.status === "OPEN" ? (
                  <AdminButton
                    label="Đánh dấu đã xem"
                    variant="outline"
                    onPress={() => setDecision("REVIEWED")}
                  />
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
              </View>
            ) : null}
            {actionError ? (
              <AdminText style={{ color: "#B91C1C" }}>{actionError}</AdminText>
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
