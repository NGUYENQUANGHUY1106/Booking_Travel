import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import { bookingApiError } from './booking-quote-api';
import { useTravelerStore } from './store';
import { colors } from './theme';
import { Button, Card, Field, T, TravelerScaffold, go } from './ui';
import { BookingLine, BookingNotice, bookingStyles } from './booking-ui';

type RefundRequest = {
  id: string;
  bookingId: string;
  paymentId: string;
  provider: string;
  amount: string | null;
  currency: string;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'PROCESSING' | 'FAILED' | 'REJECTED' | 'COMPLETED';
  reason: string;
  reviewReason: string | null;
  createdAt: string;
  completedAt: string | null;
};
type CancellationPreview = {
  bookingId: string;
  bookingStatus: string;
  canCancel: boolean;
  reason: string | null;
  policySnapshot: string | null;
  paymentMethod: string;
  currency: string;
  paidAmount: string;
  refundEstimate: string | null;
  cancellationFee: string | null;
  refundPercent: number | null;
  requiresManualPolicyReview: boolean;
  requests: RefundRequest[];
};

const STATUS: Record<RefundRequest['status'], string> = {
  PENDING_REVIEW: 'Chờ quản trị viên duyệt',
  APPROVED: 'Đã duyệt, chờ gửi cổng hoàn tiền',
  PROCESSING: 'Đang chờ xác nhận từ cổng hoàn tiền',
  FAILED: 'Cổng hoàn tiền báo thất bại',
  REJECTED: 'Bị từ chối',
  COMPLETED: 'Đã hoàn tiền',
};

function amount(value: string | null, currency: string) {
  if (value === null) return 'Chờ đối soát thủ công';
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(parsed)
    : 'Chưa xác định';
}

export function LiveCancellationScreen() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const localId = useTravelerStore((state) => state.serverBooking?.id);
  const sessionId = useTravelerStore((state) => state.session?.mode === 'api' ? state.session.userId : '');
  const bookingId = params.bookingId ?? localId;
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ['cancellation-preview', sessionId, bookingId],
    enabled: Boolean(bookingId),
    queryFn: async () => (await apiClient.get<CancellationPreview>(`/bookings/${bookingId}/cancellation-preview`)).data,
    staleTime: 0,
  });
  const cancel = useMutation({
    mutationFn: async () => (await apiClient.post(`/bookings/${bookingId}/cancel`, { reason: reason.trim() })).data,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-server-bookings', sessionId] }),
        queryClient.invalidateQueries({ queryKey: ['cancellation-preview', sessionId, bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['my-refunds', sessionId] }),
      ]);
      go('refund-request', { bookingId: bookingId! });
    },
    onError: (caught) => setError(bookingApiError(caught)),
  });
  const data = preview.data;
  return <TravelerScaffold editorial title="Hủy đặt phòng" back footer={data?.canCancel ? <Button label={cancel.isPending ? 'Đang gửi...' : 'Xác nhận hủy đặt phòng'} disabled={cancel.isPending || reason.trim().length < 2} onPress={() => { setError(''); cancel.mutate(); }} /> : undefined}>
    {!bookingId ? <Card><T>Chưa chọn đặt phòng cần hủy.</T><Button label="Đặt phòng của tôi" onPress={() => go('my-bookings')} /></Card> : null}
    {preview.isLoading ? <BookingNotice title="Đang kiểm tra chính sách hủy" loading /> : null}
    {preview.error ? <BookingNotice title="Chưa tải được chính sách hủy" detail={bookingApiError(preview.error)} tone="danger"><Button label="Thử lại" onPress={() => void preview.refetch()} /></BookingNotice> : null}
    {data ? <>
      <Card style={bookingStyles.panel}>
        <T accessibilityRole="header" weight="semibold" style={bookingStyles.heading}>Chính sách hủy và hoàn tiền</T>
        <T style={bookingStyles.description}>{data.policySnapshot || 'Booking này chưa có chính sách hủy dạng văn bản.'}</T>
        <BookingLine label="Đã thanh toán" value={amount(data.paidAmount, data.currency)} />
        {data.paymentMethod === 'PAY_AT_HOTEL' || data.paidAmount === '0' ? <T style={bookingStyles.description}>Chưa thu tiền trước nên không phát sinh hoàn tiền.</T>
          : data.requiresManualPolicyReview ? <BookingNotice title="Cần đối soát thủ công" detail="Chính sách của đặt phòng này chưa có quy tắc cấu trúc. Hệ thống chưa thực hiện hoàn tiền." tone="warning" />
          : <>
            <BookingLine label="Phí hủy" value={amount(data.cancellationFee, data.currency)} />
            <BookingLine label={`Dự kiến hoàn (${data.refundPercent ?? 0}%)`} value={amount(data.refundEstimate, data.currency)} total />
          </>}
      </Card>
      {data.canCancel ? <Card style={bookingStyles.panel}>
        <Field label="Lý do hủy đặt phòng" value={reason} onChangeText={setReason} multiline placeholder="Nhập lý do hủy" />
        <T style={bookingStyles.meta}>Nhập ít nhất 2 ký tự để xác nhận hủy.</T>
      </Card> : <BookingNotice title="Không thể hủy đặt phòng" detail={data.reason ?? undefined} tone="warning" />}
      {error ? <BookingNotice title="Chưa hủy được đặt phòng" detail={error} tone="danger" /> : null}
      {data.requests.length ? <Button label="Theo dõi yêu cầu hoàn tiền" secondary onPress={() => go('refund-request', { bookingId: data.bookingId })} /> : null}
    </> : null}
  </TravelerScaffold>;
}

export function LiveRefundRequestScreen() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const sessionId = useTravelerStore((state) => state.session?.mode === 'api' ? state.session.userId : '');
  const refunds = useQuery({
    queryKey: ['my-refunds', sessionId],
    queryFn: async () => (await apiClient.get<RefundRequest[]>('/refunds')).data,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => query.state.data?.some((item) => ['PENDING_REVIEW', 'APPROVED', 'PROCESSING'].includes(item.status)) ? 30_000 : false,
  });
  const { refetch } = refunds;
  useEffect(() => { const listener = AppState.addEventListener('change', (state) => { if (state === 'active') void refetch(); }); return () => listener.remove(); }, [refetch]);
  const visible = params.bookingId ? refunds.data?.filter((item) => item.bookingId === params.bookingId) : refunds.data;
  return <TravelerScaffold editorial title="Theo dõi hoàn tiền" back>
    <T style={bookingStyles.description}>Theo dõi yêu cầu hoàn tiền sau khi hủy đặt phòng đã thanh toán. Trạng thái hoàn tất xuất hiện khi cổng thanh toán xác nhận.</T>
    {refunds.isLoading ? <BookingNotice title="Đang tải yêu cầu hoàn tiền" loading /> : null}
    {refunds.error ? <BookingNotice title="Chưa tải được yêu cầu hoàn tiền" detail={bookingApiError(refunds.error)} tone="danger"><Button label="Thử lại" onPress={() => void refunds.refetch()} /></BookingNotice> : null}
    {visible?.length ? visible.map((item) => <Card key={item.id} style={bookingStyles.panel}>
      <BookingNotice title={STATUS[item.status]} tone={item.status === 'COMPLETED' ? 'success' : item.status === 'FAILED' || item.status === 'REJECTED' ? 'danger' : 'info'} />
      <BookingLine label="Mã yêu cầu" value={item.id} />
      <BookingLine label="Phương thức" value={item.provider === 'SIMULATOR' ? 'Cổng mô phỏng' : item.provider} />
      <BookingLine label="Gửi lúc" value={new Date(item.createdAt).toLocaleString('vi-VN')} />
      <T>Lý do hủy: {item.reason}</T>
      {item.reviewReason ? <T>Phản hồi quản trị: {item.reviewReason}</T> : null}
      {item.status === 'FAILED' ? <T style={{ color: colors.error }}>Vui lòng liên hệ hỗ trợ để đối soát.</T> : null}
      {item.status === 'COMPLETED' && item.completedAt ? <BookingLine label="Hoàn tất" value={new Date(item.completedAt).toLocaleString('vi-VN')} /> : null}
      <BookingLine label="Số tiền hoàn" value={amount(item.amount, item.currency)} total />
    </Card>) : !refunds.isLoading && !refunds.error ? <BookingNotice title={params.bookingId ? 'Đặt phòng này chưa có yêu cầu hoàn tiền' : 'Chưa có yêu cầu hoàn tiền'}>
      <Button label="Xem đặt phòng" onPress={() => go('my-bookings')} />
    </BookingNotice> : null}
    <Button label="Làm mới trạng thái" secondary onPress={() => void refunds.refetch()} />
  </TravelerScaffold>;
}
