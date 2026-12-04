import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
  openAdminDetail,
} from "../shared/ui";

type Event = {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  requestId: string | null;
  outcome: string;
  createdAt: string;
  source: string;
  relatedIds: unknown;
};
type Page = {
  items: Event[];
  hasMore: boolean;
  page: number;
  generatedAt: string;
  historyNote: string;
};
const destination: Record<string, string> = {
  USER: "users",
  OWNER_APPLICATION: "owner-verification",
  HOTEL: "hotels",
  BOOKING: "bookings",
  PAYMENT: "payments",
  REFUND_REQUEST: "refunds",
  REPORT: "reports",
  FRAUD_FLAG: "fraud",
};
const details = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value)
        .map(([key, item]) => `${key}: ${String(item)}`)
        .join(" · ")
    : "";

export function AuditScreen() {
  const session = useTravelerStore((state) => state.session);
  const enabled = session?.mode === "api" && session.role === "ADMIN";
  const [actorId, setActorId] = useState("");
  const [action, setAction] = useState("");
  const [entityId, setEntityId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [entityType, setEntityType] = useState("");
  const [page, setPage] = useState(1);
  const filters = {
    actorId,
    action,
    entityId,
    requestId,
    dateFrom,
    dateTo,
    entityType,
  };
  const query = useQuery({
    queryKey: [
      "admin-audit",
      session?.mode === "api" ? session.userId : "",
      page,
      filters,
    ],
    queryFn: async () =>
      (
        await apiClient.get<Page>("/admin/audit-log", {
          params: { ...filters, page, limit: 25 },
        })
      ).data,
    enabled,
    retry: false,
    staleTime: 3000,
  });
  const change = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };
  return (
    <AdminPage
      title="Nhật ký hệ thống"
      subtitle="Lịch sử thao tác quản trị từ dữ liệu thật; chỉ xem, không thể sửa hoặc xóa."
    >
      <AdminCard title="Lọc nhật ký">
        <AdminInput
          label="Mã Admin"
          value={actorId}
          onChangeText={(v) => change(setActorId, v)}
          placeholder="actorId"
        />
        <AdminInput
          label="Hành động"
          value={action}
          onChangeText={(v) => change(setAction, v)}
          placeholder="Ví dụ APPROVED"
        />
        <AdminInput
          label="Loại đối tượng"
          value={entityType}
          onChangeText={(v) => change(setEntityType, v)}
          placeholder="HOTEL, USER, FRAUD_FLAG..."
        />
        <AdminInput
          label="Mã đối tượng"
          value={entityId}
          onChangeText={(v) => change(setEntityId, v)}
          placeholder="entityId"
        />
        <AdminInput
          label="Mã yêu cầu"
          value={requestId}
          onChangeText={(v) => change(setRequestId, v)}
          placeholder="requestId"
        />
        <AdminInput
          label="Từ ngày"
          value={dateFrom}
          onChangeText={(v) => change(setDateFrom, v)}
          placeholder="YYYY-MM-DD"
        />
        <AdminInput
          label="Đến trước ngày"
          value={dateTo}
          onChangeText={(v) => change(setDateTo, v)}
          placeholder="YYYY-MM-DD"
        />
        <AdminButton label="Làm mới" onPress={() => void query.refetch()} />
      </AdminCard>
      {!enabled ? (
        <AdminCard>
          <AdminText>Cần đăng nhập bằng tài khoản Admin.</AdminText>
        </AdminCard>
      ) : query.isPending ? (
        <AdminSkeleton />
      ) : query.isError ? (
        <AdminCard title="Không tải được nhật ký">
          <AdminText>
            {query.error instanceof Error
              ? query.error.message
              : "Vui lòng thử lại."}
          </AdminText>
          <AdminButton
            label="Thử lại"
            onPress={() => void query.refetch()}
          />
        </AdminCard>
      ) : (
        <>
          {query.data?.items.length ? (
            query.data.items.map((event) => (
              <AdminCard key={event.id}>
                <AdminRow
                  title={`${event.action} · ${event.entityType}`}
                  subtitle={`${new Date(event.createdAt).toLocaleString("vi-VN")} · Admin ${event.actorId} · ${event.entityId}`}
                  status={event.outcome}
                  onPress={
                    destination[event.entityType]
                      ? () =>
                          openAdminDetail(
                            destination[event.entityType],
                            event.entityId,
                          )
                      : undefined
                  }
                />
                {event.reason ? (
                  <AdminText>Lý do: {event.reason}</AdminText>
                ) : null}
                {details(event.before) || details(event.after) ? (
                  <AdminText>
                    Trước: {details(event.before) || "Chưa ghi"} → Sau:{" "}
                    {details(event.after) || "Chưa ghi"}
                  </AdminText>
                ) : null}
                {event.requestId ? (
                  <AdminText>Mã yêu cầu: {event.requestId}</AdminText>
                ) : null}
                <AdminText>Nguồn: {event.source}</AdminText>
              </AdminCard>
            ))
          ) : (
            <AdminCard>
              <AdminText>Chưa có sự kiện phù hợp.</AdminText>
            </AdminCard>
          )}
          <AdminCard>
            <AdminText>{query.data?.historyNote}</AdminText>
            <AdminText>Trang {page}</AdminText>
            <AdminButton
              label="Trước"
              variant="outline"
              disabled={page === 1}
              onPress={() => setPage(page - 1)}
            />
            <AdminButton
              label="Sau"
              variant="outline"
              disabled={!query.data?.hasMore}
              onPress={() => setPage(page + 1)}
            />
          </AdminCard>
        </>
      )}
    </AdminPage>
  );
}
