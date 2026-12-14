import { useEffect, useRef, useState } from 'react';
import { AppState, Image, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router, type Href, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { bookingApiError } from './booking-quote-api';
import { initServerPayment, paymentStatus, type PaymentStatusResponse } from './payment-api';
import { paymentDestination } from './payment-state';
import { dateLabel } from './data';
import { publicMediaUrl } from './public-hotels';
import { colors } from './theme';
import { Button, Card, T, TravelerScaffold, go } from './ui';
import { BookingLine, BookingNotice, bookingStyles } from './booking-ui';

const POLL_LIMIT_MS = 120_000;

function replacePaymentScreen(id: 'payment-processing' | 'payment-success' | 'payment-failed', paymentId: string) {
  router.replace({ pathname: '/user/screen/[id]', params: { id, paymentId } } as Href);
}

function amount(value: string, currency: string) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(Number(value));
}

function failureMessage(reason: string | null) {
  if (reason === 'TEST_DECLINED') return 'Giao dịch mô phỏng bị từ chối.';
  if (reason === 'USER_CANCELLED') return 'Bạn đã hủy giao dịch tại cổng thanh toán.';
  return 'Cổng thanh toán từ chối giao dịch.';
}

function usePaymentStatus(paymentId: string, polling = false) {
  const [timedOut, setTimedOut] = useState(false);
  const [pollCount, setPollCount] = useState(0);
  useEffect(() => {
    if (!polling || !paymentId) return;
    const timer = setTimeout(() => setTimedOut(true), POLL_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [paymentId, polling]);
  const query = useQuery({
    queryKey: ['payment-status', paymentId],
    enabled: Boolean(paymentId),
    queryFn: async ({ signal }) => {
      const result = await paymentStatus(paymentId, signal);
      setPollCount((count) => count + 1);
      return result;
    },
    retry: false,
    refetchInterval: (state) => {
      if (!polling || timedOut) return false;
      if (state.state.data?.reconciliationRequired) return false;
      if (state.state.data?.paymentStatus !== 'PENDING' || state.state.data?.bookingStatus !== 'PENDING_PAYMENT') return false;
      return Math.min(12_000, 2_000 * Math.max(1, pollCount)) + Math.round(Math.random() * 500);
    },
  });
  const { refetch } = query;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && paymentId) void refetch();
    });
    return () => subscription.remove();
  }, [paymentId, refetch]);
  return { ...query, timedOut };
}

function PaymentSummary({ payment, paid = false }: { payment: PaymentStatusResponse; paid?: boolean }) {
  return <Card style={bookingStyles.panel}>
    <BookingLine label="Mã đặt phòng" value={payment.bookingCode} />
    <BookingLine label="Mã giao dịch" value={payment.merchantReference} />
    <BookingLine label={paid ? 'Tổng đã thanh toán' : 'Số tiền giao dịch'} value={amount(payment.amount, payment.currency)} total />
  </Card>;
}

function SePayTransfer({ payment }: { payment: PaymentStatusResponse }) {
  const [feedback, setFeedback] = useState('');
  const [expiredDeadline, setExpiredDeadline] = useState<string | null>(null);
  const transfer = payment.transfer;
  const deadline = payment.holdExpiresAt;
  useEffect(() => {
    if (!transfer || !deadline) return;
    const remaining = Date.parse(deadline) - Date.parse(payment.serverNow);
    const timer = setTimeout(() => setExpiredDeadline(deadline), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [deadline, payment.serverNow, transfer]);
  if (!transfer || expiredDeadline === deadline) return null;
  return <Card style={bookingStyles.panel}>
    <T weight="semibold">Booking Travel · SePay</T>
    {transfer.environment === 'test' ? <BookingNotice title="SePay Test mode" detail="Mô phỏng giao dịch trong dashboard SePay. Mã QR thử nghiệm chỉ chứa mã đơn và số tiền." /> : null}
    <BookingLine label="Khách sạn" value={payment.hotelName} />
    <BookingLine label="Phòng và khách" value={`${payment.roomName} · ${payment.adults + payment.children} khách`} />
    <BookingLine label="Kỳ lưu trú" value={`${dateLabel(payment.checkIn.slice(0, 10))} – ${dateLabel(payment.checkOut.slice(0, 10))}`} />
    <View style={{ alignItems: 'center' }} accessible accessibilityLabel="Mã QR thanh toán SePay">
      {transfer.testQrContent ? <QRCode size={180} quietZone={12} value={transfer.testQrContent} /> : null}
      {transfer.qrUrl ? <Image accessibilityLabel="Mã VietQR chuyển khoản" source={{ uri: transfer.qrUrl }} style={{ width: 180, height: 180 }} resizeMode="contain" /> : null}
    </View>
    <BookingLine label="Ngân hàng" value={transfer.bank} />
    <BookingLine label="Người thụ hưởng" value={transfer.accountName} />
    <BookingLine label="Số tài khoản" value={transfer.accountNumber} />
    <BookingLine label="Nội dung" value={transfer.content} />
    <Button secondary label="Sao chép thông tin thanh toán" onPress={() => {
      const text = `${transfer.bank}\n${transfer.accountName}\n${transfer.accountNumber}\n${payment.amount} ${payment.currency}\n${transfer.content}`;
      void Clipboard.setStringAsync(text).then((copied) => setFeedback(copied ? 'Đã sao chép.' : 'Chưa sao chép được.')).catch(() => setFeedback('Chưa sao chép được.'));
    }} />
    {feedback ? <T accessibilityLiveRegion="polite">{feedback}</T> : null}
  </Card>;
}

function HoldCountdown({ payment }: { payment: PaymentStatusResponse }) {
  const [clock, setClock] = useState({ serverNow: '', receivedAt: 0, now: 0 });
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setClock((previous) => previous.serverNow === payment.serverNow
        ? { ...previous, now }
        : { serverNow: payment.serverNow, receivedAt: now, now });
    }, 1_000);
    return () => clearInterval(timer);
  }, [payment.serverNow]);
  if (payment.bookingStatus !== 'PENDING_PAYMENT' || !payment.holdExpiresAt || clock.serverNow !== payment.serverNow) return null;
  const serverTime = Date.parse(payment.serverNow);
  const deadline = Date.parse(payment.holdExpiresAt);
  const currentServerTime = serverTime + clock.now - clock.receivedAt;
  const seconds = Number.isFinite(deadline) && Number.isFinite(currentServerTime) ? Math.max(0, Math.ceil((deadline - currentServerTime) / 1_000)) : 0;
  return <BookingNotice title="Phòng đang được giữ" tone="warning"
    detail={seconds > 0 ? `Còn ${Math.floor(seconds / 60)} phút ${String(seconds % 60).padStart(2, '0')} giây để thanh toán.` : 'Đã đến hạn giữ phòng. Đang kiểm tra trạng thái trên máy chủ.'} />;
}

export function PaymentProcessing() {
  const { paymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const navigated = useRef(false);
  const status = usePaymentStatus(paymentId ?? '', true);
  const data = status.data;
  useEffect(() => {
    if (!paymentId || navigated.current || !data) return;
    const destination = paymentDestination(data);
    if (destination === 'success') {
      navigated.current = true;
      replacePaymentScreen('payment-success', paymentId);
    } else if (destination === 'failed') {
      navigated.current = true;
      replacePaymentScreen('payment-failed', paymentId);
    }
  }, [paymentId, data]);
  if (data && ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(data.paymentStatus)) {
    return <TravelerScaffold editorial title="Trạng thái hoàn tiền" back>
      <BookingNotice title={data.paymentStatus === 'REFUNDED' ? 'Đã hoàn tiền toàn bộ' : 'Đã hoàn tiền một phần'} tone="success" />
      <PaymentSummary payment={data} />
      <Button label="Xem yêu cầu hoàn tiền" onPress={() => go('refund-request', { bookingId: data.bookingId })} />
    </TravelerScaffold>;
  }

  return <TravelerScaffold editorial title="Trạng thái thanh toán" back footer={paymentId ? <Button
    label={status.isFetching ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái'} disabled={status.isFetching} onPress={() => void status.refetch()} /> : undefined}>
    {!paymentId ? <BookingNotice title="Thiếu mã giao dịch" detail="Mở Đặt phòng của tôi để tra lại giao dịch." tone="danger" />
      : status.error ? <BookingNotice title="Chưa xác minh được giao dịch" detail={bookingApiError(status.error)} tone="danger" />
      : data?.reconciliationRequired ? <BookingNotice title="Giao dịch cần đối soát" detail="Hệ thống đã ghi nhận giao dịch. Vui lòng chờ kiểm tra trước khi thanh toán lại." tone="warning" />
      : status.timedOut ? <BookingNotice title="Chưa xác nhận được thanh toán" detail="Bạn có thể kiểm tra lại trong Đặt phòng của tôi." tone="warning" />
      : <BookingNotice title={data ? 'Đang chờ xác nhận thanh toán' : 'Đang kiểm tra trạng thái'}
          detail="Vui lòng chờ xác nhận từ cổng thanh toán trước khi đặt lại." loading={status.isLoading} />}
    {data ? <><PaymentSummary payment={data} />{!data.reconciliationRequired ? <HoldCountdown payment={data} /> : null}<SePayTransfer payment={data} /></> : null}
    <Button label={data ? 'Quay lại đơn đặt phòng' : 'Đặt phòng của tôi'} secondary onPress={() => data ? go('booking-detail', { bookingId: data.bookingId }) : go('my-bookings')} />
  </TravelerScaffold>;
}

export function PaymentSuccess() {
  const { paymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const status = usePaymentStatus(paymentId ?? '');
  const payment = status.data;
  const verified = payment?.paymentStatus === 'SUCCESS' && payment.bookingStatus === 'CONFIRMED';
  return <TravelerScaffold editorial title={verified && !status.isError ? 'Đặt phòng thành công' : 'Xác minh thanh toán'}>
    {status.isLoading ? <BookingNotice title="Đang xác minh thanh toán" loading /> : null}
    {status.error ? <BookingNotice title="Không thể xác minh giao dịch này" detail={bookingApiError(status.error)} tone="danger">
      <Button label="Kiểm tra lại" onPress={() => void status.refetch()} />
    </BookingNotice> : null}
    {!paymentId ? <BookingNotice title="Thiếu mã giao dịch" detail="Mở Đặt phòng của tôi để tra lại giao dịch." tone="danger">
      <Button label="Đặt phòng của tôi" onPress={() => go('my-bookings')} />
    </BookingNotice> : null}
    {payment && !verified && !status.isError ? <BookingNotice title="Chưa xác nhận được thanh toán" tone="warning">
      <Button label="Kiểm tra trạng thái" onPress={() => replacePaymentScreen('payment-processing', paymentId!)} />
    </BookingNotice> : null}
    {payment && verified && !status.isError ? <>
      <BookingNotice title="Thanh toán đã được xác nhận" tone="success" />
      <Card style={bookingStyles.panel}>
        <View style={bookingStyles.hotel}>
          {payment.hotelCoverImageUrl ? <Image accessibilityLabel={`Ảnh ${payment.hotelName}`} source={{ uri: publicMediaUrl(payment.hotelCoverImageUrl) }} style={bookingStyles.hotelImage} /> : null}
          <View style={bookingStyles.hotelCopy}>
            <T weight="display" style={bookingStyles.editorialTitle}>{payment.hotelName}</T>
            <T style={bookingStyles.description}>{payment.roomName}</T>
            <T style={bookingStyles.meta}>{dateLabel(payment.checkIn.slice(0, 10))} – {dateLabel(payment.checkOut.slice(0, 10))} · {payment.nights} đêm · {payment.adults + payment.children} khách</T>
          </View>
        </View>
        <BookingLine label="Nhận phòng" value={dateLabel(payment.checkIn.slice(0, 10)) + (payment.hotelCheckInTime ? ` · từ ${payment.hotelCheckInTime}` : '')} />
      </Card>
      <PaymentSummary payment={payment} paid />
      <Button label="Xem mã QR nhận phòng" onPress={() => go('qr-ticket', { bookingId: payment.bookingId })} />
      <Button label="Xem đặt phòng" secondary onPress={() => go('booking-detail', { bookingId: payment.bookingId })} />
      <Button label="Về trang chủ" secondary onPress={() => router.replace('/user' as Href)} />
    </> : null}
  </TravelerScaffold>;
}

export function PaymentFailed() {
  const { paymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const status = usePaymentStatus(paymentId ?? '');
  const payment = status.data;
  const trulyFailed = Boolean(payment && payment.bookingStatus !== 'CONFIRMED' && paymentDestination(payment) === 'failed');
  const holdExpired = payment?.bookingStatus === 'EXPIRED';
  const heading = payment?.reconciliationRequired ? 'Cần đối soát thanh toán'
    : holdExpired ? 'Hết hạn giữ phòng'
    : payment?.paymentStatus === 'CANCELLED' || payment?.bookingStatus === 'CANCELLED' ? 'Giao dịch đã hủy'
    : trulyFailed ? 'Thanh toán thất bại' : 'Trạng thái thanh toán';
  const canRetry = payment?.canRetry ?? false;
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  return <TravelerScaffold editorial title={status.isError ? 'Trạng thái thanh toán' : heading} back footer={canRetry ? <Button label={retrying ? 'Đang thử lại...' : 'Thử thanh toán lại'} disabled={retrying} onPress={() => {
    if (!payment) return;
    setRetrying(true); setRetryError('');
    void initServerPayment(payment.bookingId).then((next) => replacePaymentScreen('payment-processing', next.paymentId)).catch((error: unknown) => setRetryError(bookingApiError(error))).finally(() => setRetrying(false));
  }} /> : undefined}>
    {status.isLoading ? <BookingNotice title="Đang xác minh trạng thái" loading /> : null}
    {status.error || !paymentId ? <BookingNotice title={paymentId ? 'Chưa xác minh được trạng thái thanh toán' : 'Thiếu mã giao dịch'} tone="danger">
      {paymentId ? <Button label="Kiểm tra lại" onPress={() => void status.refetch()} /> : null}
    </BookingNotice> : null}
    {payment && !trulyFailed ? <Card><T accessibilityRole="alert">{payment.bookingStatus === 'CONFIRMED' ? 'Đặt phòng đã được xác nhận qua giao dịch khác.' : 'Giao dịch chưa thất bại. Vui lòng tiếp tục kiểm tra trạng thái.'}</T><Button label={payment.bookingStatus === 'CONFIRMED' ? 'Xem đặt phòng' : 'Kiểm tra trạng thái'} onPress={() => payment.bookingStatus === 'CONFIRMED' ? go('booking-detail', { bookingId: payment.bookingId }) : replacePaymentScreen('payment-processing', paymentId!)} /></Card> : null}
    {payment && trulyFailed && !status.isError ? <>
      <BookingNotice title={heading} tone={payment.reconciliationRequired ? 'warning' : 'danger'}
        detail={payment.reconciliationRequired ? 'Cổng đã báo thanh toán sau khi đơn hết hiệu lực. Vui lòng liên hệ hỗ trợ để đối soát trước khi đặt lại.'
          : holdExpired ? 'Thời hạn giữ phòng đã hết. Kiểm tra trạng thái giao dịch trước khi đặt phòng mới.'
          : payment.paymentStatus === 'FAILED' || payment.paymentStatus === 'CANCELLED' ? failureMessage(payment.failureReason)
          : 'Bạn có thể kiểm tra giao dịch trong Đặt phòng của tôi.'} />
      <PaymentSummary payment={payment} />
    </> : null}
    {retryError ? <T accessibilityRole="alert" style={{ color: colors.error }}>{retryError}</T> : null}
    {payment?.bookingStatus === 'EXPIRED' && payment.paymentStatus === 'FAILED' && !payment.reconciliationRequired ? <Button label="Tìm phòng mới" onPress={() => go('rooms')} /> : null}
    <Button label="Đặt phòng của tôi" secondary onPress={() => go('my-bookings')} />
  </TravelerScaffold>;
}
