import { useEffect, useState } from 'react';
import { useTravelerLanguage } from './display-preferences';
import { AppState, Image, View } from 'react-native';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, type Href, useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/services/api-client';
import { bookingApiError, cancelServerBooking, createServerBooking, getServerBooking, useBookingQuote, type ServerBookingQuote, type ServerBooking } from './booking-quote-api';
import { BOOKING_HISTORY_FILTERS, bookingHistorySections, bookingStatusLabel, type BookingHistoryFilter } from './booking-history';
import { availablePaymentMethods, initializePayAtHotel, initServerPayment, latestBookingPayment } from './payment-api';
import { createIdempotencyKey } from './payment-model';
import { PaymentFailed, PaymentProcessing, PaymentSuccess } from './LivePaymentScreens';
import { dateLabel } from './data';
import { publicMediaUrl } from './public-hotels';
import { useTravelerStore } from './store';
import { confirmedStayForHotel, guestContextKey, todayInVietnam } from './stay-context';
import { colors } from './theme';
import { Button, Card, Chip, Field, SectionTitle, T, TravelerScaffold, go } from './ui';
import { BookingInvoiceScreen } from './BookingInvoiceScreen';
import { LiveBookingConfirmationScreen } from './LiveBookingConfirmationScreen';
import { TravelPlannerCard } from './TravelPlannerCard';
import { TripWeatherCard } from './TripWeatherCard';
import { useStayReminders } from './booking-api';
import { PriceInsightCard } from './PriceInsightCard';
import { color, semantic, space } from '@/theme';
import { BookingChoice, BookingFooter, BookingLine, BookingNotice, BookingSteps, bookingStyles } from './booking-ui';

type LiveScreen = 'booking-review' | 'guest-info' | 'special-requests' | 'voucher' | 'price-breakdown' | 'payment-method' | 'payment-confirm' | 'payment-processing' | 'payment-success' | 'payment-failed' | 'booking-confirmation' | 'my-bookings' | 'booking-detail' | 'qr-ticket' | 'cancel-booking' | 'invoice';

function money(amount: string, currency: string) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(value);
}

function PriceRow({ label, amount, currency, bold = false }: { label: string; amount: string; currency: string; bold?: boolean }) {
  return <BookingLine label={label} value={money(amount, currency)} total={bold} />;
}

function CheckoutFooter({ quote, label, disabled, onPress }: { quote?: ServerBookingQuote; label: string; disabled: boolean; onPress: () => void }) {
  return <BookingFooter>
    {quote ? <PriceRow label="Tổng tiền" amount={quote.finalAmount} currency={quote.currency} bold /> : null}
    <Button label={label} disabled={disabled} onPress={onPress} />
  </BookingFooter>;
}

export function LivePriceInsightScreen() {
  const { data, valid, isFetching, error, refetch, secondsLeft } = useActiveQuote();
  return <TravelerScaffold editorial title="Phân tích giá" back>
    <QuoteState quote={data} valid={valid} loading={isFetching} error={error} retry={() => void refetch()} secondsLeft={secondsLeft} />
    {data && valid ? <PriceInsightCard key={data.quoteId} quote={data} /> : null}
  </TravelerScaffold>;
}

function QuotePrice({ quote, details = false }: { quote: ServerBookingQuote; details?: boolean }) {
  return <View style={bookingStyles.group}>
    {details ? <View><T weight="semibold" style={bookingStyles.meta}>Giá theo đêm</T>{quote.nightlyRates.map((night) => <PriceRow key={night.date} label={`${dateLabel(night.date)} · ${night.quantity} phòng`} amount={night.amount} currency={quote.currency} />)}</View> : null}
    <PriceRow label={`Giá phòng · ${quote.nights} đêm · ${quote.roomCount} phòng`} amount={quote.roomSubtotal} currency={quote.currency} />
    {quote.taxes.map((line, index) => <PriceRow key={`tax-${index}`} label={line.label} amount={line.amount} currency={quote.currency} />)}
    {quote.fees.map((line, index) => <PriceRow key={`fee-${index}`} label={line.label} amount={line.amount} currency={quote.currency} />)}
    {quote.discounts.map((line, index) => <PriceRow key={`discount-${index}`} label={line.label} amount={`-${line.amount}`} currency={quote.currency} />)}
    {quote.promotionReasonCode === 'OWNER_PROMOTION_NOT_STACKABLE_WITH_PLATFORM_VOUCHER' ? <T style={{ color: colors.muted, fontSize: 12 }}>Mã nền tảng đã thay ưu đãi khách sạn; hai ưu đãi không cộng dồn.</T> : null}
    <PriceRow label="Tổng tiền" amount={quote.finalAmount} currency={quote.currency} bold />
  </View>;
}

function QuoteHotel({ quote }: { quote: ServerBookingQuote }) {
  return <Card style={bookingStyles.panel}>
    <View style={bookingStyles.hotel}>
      {quote.hotel.coverImageUrl ? <Image accessibilityLabel={`Ảnh ${quote.hotel.name}`} source={{ uri: publicMediaUrl(quote.hotel.coverImageUrl) }} style={bookingStyles.hotelImage} /> : null}
      <View style={bookingStyles.hotelCopy}>
        <T accessibilityRole="header" weight="display" style={bookingStyles.editorialTitle}>{quote.hotel.name}</T>
        <T style={bookingStyles.description}>{quote.room.name} · {quote.roomCount} phòng</T>
        <T style={bookingStyles.meta}>{dateLabel(quote.checkIn)} – {dateLabel(quote.checkOut)} · {quote.nights} đêm</T>
      </View>
    </View>
  </Card>;
}

function useActiveQuote() {
  const result = useBookingQuote();
  const state = useTravelerStore();
  const [now, setNow] = useState(() => Date.now());
  const [acceptedQuoteId, setAcceptedQuoteId] = useState<string | null>(null);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const valid = Boolean(now > 0 && result.data && !result.isFetching && !result.isError
    && confirmedStayForHotel(state.staySelection, state.checkIn, state.checkOut, state.selectedHotelId, result.data.hotel.id)
    && result.data.roomId === state.selectedRoomId && result.data.checkIn === state.checkIn && result.data.checkOut === state.checkOut
    && result.data.roomCount === state.rooms && result.data.adults === state.adults && result.data.children === state.children
    && new Date(result.data.expiresAt).getTime() > now);
  const canContinue = valid && (!result.data?.priceChanged || acceptedQuoteId === result.data.quoteId);
  return { ...result, valid, canContinue, acceptedQuoteId, acceptPriceChange: () => setAcceptedQuoteId(result.data?.quoteId ?? null), secondsLeft: result.data ? Math.max(0, Math.ceil((new Date(result.data.expiresAt).getTime() - now) / 1000)) : 0 };
}

function PriceChangeNotice({ quote, accepted, onAccept }: { quote?: ServerBookingQuote; accepted: boolean; onAccept: () => void }) {
  if (!quote?.priceChanged || accepted) return null;
  return <BookingNotice title="Báo giá đã thay đổi" detail="Xem tổng tiền mới và xác nhận để tiếp tục." tone="warning"><Button label="Tôi đồng ý với giá mới" onPress={onAccept} /></BookingNotice>;
}

function QuoteState({ quote, valid, loading, error, retry, secondsLeft }: { quote?: ServerBookingQuote; valid: boolean; loading: boolean; error: unknown; retry: () => void; secondsLeft: number }) {
  const session = useTravelerStore((state) => state.session);
  const selectedHotelId = useTravelerStore((state) => state.selectedHotelId);
  const selectedRoomId = useTravelerStore((state) => state.selectedRoomId);
  const staySelection = useTravelerStore((state) => state.staySelection);
  const checkIn = useTravelerStore((state) => state.checkIn);
  const checkOut = useTravelerStore((state) => state.checkOut);
  if (session?.mode !== 'api') return <Card><T>Đăng nhập để xem báo giá và đặt phòng.</T><Button label="Đăng nhập" onPress={() => router.push('/auth/login' as Href)} /></Card>;
  if (loading) return <BookingNotice title="Đang kiểm tra giá và phòng trống" loading />;
  if (!confirmedStayForHotel(staySelection, checkIn, checkOut, selectedHotelId, selectedHotelId)) return <Card><T>Chọn ngày nhận và trả phòng trước khi lấy báo giá.</T><Button label="Chọn ngày lưu trú" onPress={() => go('dates', { hotelId: selectedHotelId, ...(selectedRoomId ? { roomId: selectedRoomId } : {}) })} /></Card>;
  if (error) return <BookingNotice title="Chưa lấy được báo giá" detail={bookingApiError(error)} tone="danger"><Button label="Thử lại" onPress={retry} /><Button label="Đổi ngày hoặc phòng" secondary onPress={() => go('rooms')} /></BookingNotice>;
  if (!quote) return <Card><T>Chọn một hạng phòng và đăng nhập để xem báo giá.</T><Button label="Chọn phòng" onPress={() => go('rooms')} /></Card>;
  if (!valid) return <BookingNotice title="Báo giá đã hết hạn" tone="warning"><Button label="Lấy báo giá mới" onPress={retry} /></BookingNotice>;
  return <T style={{ color: secondsLeft <= 60 ? colors.orange : colors.muted, fontSize: 12 }}>Báo giá còn hiệu lực {Math.floor(secondsLeft / 60)} phút {secondsLeft % 60} giây. Phòng chỉ được giữ khi đặt thành công.</T>;
}

function Review() {
  const { data, valid, canContinue, acceptedQuoteId, acceptPriceChange, isFetching, error, refetch, secondsLeft } = useActiveQuote();
  const specialRequest = useTravelerStore((state) => state.specialRequest);
  const voucher = useTravelerStore((state) => state.voucher);
  return <TravelerScaffold editorial title="Xem lại đặt phòng" back footer={<CheckoutFooter quote={valid ? data : undefined} disabled={!canContinue} label="Tiếp tục · thông tin khách" onPress={() => go('guest-info')} />}>
    <BookingSteps stage={1} />
    <QuoteState quote={data} valid={valid} loading={isFetching} error={error} retry={() => void refetch()} secondsLeft={secondsLeft} />
    <PriceChangeNotice quote={data} accepted={acceptedQuoteId === data?.quoteId} onAccept={acceptPriceChange} />
    {data && valid ? <><QuoteHotel quote={data} /><Button label="Sửa ngày lưu trú" secondary onPress={() => go('dates', { hotelId: data.hotel.id, roomId: data.roomId })} />
      <SectionTitle title="Thông tin lưu trú" />
      <Card style={bookingStyles.panel}>
        <BookingLine label="Nhận phòng" value={dateLabel(data.checkIn) + (data.hotel.checkInTime ? ` · từ ${data.hotel.checkInTime}` : '')} />
        <BookingLine label="Trả phòng" value={dateLabel(data.checkOut) + (data.hotel.checkOutTime ? ` · trước ${data.hotel.checkOutTime}` : '')} />
        <BookingLine label="Khách lưu trú" value={`${data.adults} người lớn${data.children ? ` · ${data.children} trẻ em` : ''} · ${data.roomCount} phòng`} />
      </Card>
      {specialRequest ? <Card><T localized weight="semibold">Yêu cầu đặc biệt</T><T>{specialRequest}</T></Card> : null}
      <SectionTitle title="Chi tiết giá" action="Xem từng đêm ›" onPress={() => go('price-breakdown')} />
      <Button label={voucher ? `Mã ưu đãi: ${voucher}` : 'Nhập mã ưu đãi'} secondary onPress={() => go('voucher')} />
      <Card style={bookingStyles.panel}><QuotePrice quote={data} /></Card>
      {data.cancellationPolicy ? <Card><T localized weight="semibold">Chính sách hủy</T><T>{data.cancellationPolicy}</T></Card> : null}
    </> : null}
  </TravelerScaffold>;
}

function Guest({ special = false }: { special?: boolean }) {
  const state = useTravelerStore();
  const [name, setName] = useState(state.guestName || state.profile.name || '');
  const [email, setEmail] = useState(state.guestEmail || state.profile.email || '');
  const [phone, setPhone] = useState(state.guestPhone || state.profile.phone || '');
  const [note, setNote] = useState(state.specialRequest);
  const [submitted, setSubmitted] = useState(false);
  const invalidName = name.trim().length < 2;
  const invalidEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const next = () => {
    setSubmitted(true);
    if (!special && (invalidName || invalidEmail)) return;
    if (special) state.setBookingDraft({ specialRequest: note.trim() });
    else state.confirmGuestDetails({ guestName: name.trim(), guestEmail: email.trim(), guestPhone: phone.trim(), specialRequest: note.trim() });
    go(special ? 'booking-review' : 'price-breakdown');
  };

  return <TravelerScaffold editorial title={special ? 'Yêu cầu đặc biệt' : 'Thông tin khách lưu trú'} back
    footer={<BookingFooter><Button label={special ? 'Tiếp tục' : 'Tiếp tục · chi phí'} onPress={next} /></BookingFooter>}>
    {!special ? <>
      <BookingSteps stage={2} />
      <Card style={bookingStyles.panel}>
        <T style={bookingStyles.description}>Dùng họ tên của khách sẽ nhận phòng và email để nhận xác nhận đặt phòng.</T>
        <Field label="Họ tên khách" value={name} onChangeText={setName} autoComplete="name" error={submitted && invalidName ? 'Nhập họ tên có ít nhất 2 ký tự.' : undefined} />
        <Field label="Email xác nhận" value={email} keyboardType="email-address" onChangeText={setEmail} autoComplete="email" error={submitted && invalidEmail ? 'Nhập email hợp lệ, ví dụ ten@example.com.' : undefined} />
        <Field label="Số điện thoại" value={phone} keyboardType="phone-pad" onChangeText={setPhone} autoComplete="tel" />
        <T style={bookingStyles.meta}>Số điện thoại là tùy chọn.</T>
      </Card>
    </> : null}
    <Card style={bookingStyles.panel}><Field label="Yêu cầu đặc biệt (nếu có)" value={note} onChangeText={setNote} multiline /></Card>
  </TravelerScaffold>;
}

function Breakdown() {
  const { data, valid, canContinue, acceptedQuoteId, acceptPriceChange, isFetching, error, refetch, secondsLeft } = useActiveQuote();
  const state = useTravelerStore();
  const guestReady = Boolean(state.guestConfirmedKey && state.guestConfirmedKey === guestContextKey(state.selectedRoomId, state.checkIn, state.checkOut, state.adults, state.children, state.rooms, state.staySelection));
  return <TravelerScaffold editorial title="Chi tiết thanh toán" back footer={<CheckoutFooter quote={valid ? data : undefined} disabled={!canContinue} label={guestReady ? 'Tiếp tục · thanh toán' : 'Tiếp tục · thông tin khách'} onPress={() => go(guestReady ? 'payment-method' : 'guest-info')} />}>
    {guestReady ? <BookingSteps stage={3} /> : null}
    <QuoteState quote={data} valid={valid} loading={isFetching} error={error} retry={() => void refetch()} secondsLeft={secondsLeft} />
    <PriceChangeNotice quote={data} accepted={acceptedQuoteId === data?.quoteId} onAccept={acceptPriceChange} />
    {data && valid ? <><QuoteHotel quote={data} /><Button label={state.voucher ? `Đổi mã ưu đãi: ${state.voucher}` : 'Nhập mã ưu đãi'} secondary onPress={() => go('voucher')} /><Card><T localized weight="semibold" style={{ fontSize: 18 }}>Chi tiết giá</T><QuotePrice quote={data} details /></Card><PriceInsightCard key={data.quoteId} quote={data} />{data.cancellationPolicy ? <Card><T localized weight="semibold">Chính sách hủy</T><T>{data.cancellationPolicy}</T></Card> : null}<T style={bookingStyles.meta}>Phương thức thanh toán được chọn sau khi xác nhận thông tin khách.</T></> : null}
  </TravelerScaffold>;
}

function Voucher() {
  const current = useTravelerStore((state) => state.voucher);
  const setBookingDraft = useTravelerStore((state) => state.setBookingDraft);
  const [code, setCode] = useState(current);
  const quote = useBookingQuote();
  const applied = Boolean(current && quote.data?.discounts.some((line) => line.label.includes(current)));
  return <TravelerScaffold editorial title="Mã ưu đãi" back footer={<BookingFooter><Button label="Tiếp tục" disabled={Boolean(current && !applied)} onPress={() => go('price-breakdown')} /></BookingFooter>}>
    <Card style={bookingStyles.panel}><Field label="Mã ưu đãi của khách sạn hoặc nền tảng" value={code} onChangeText={setCode} autoCapitalize="characters" />
    <Button label="Kiểm tra và áp dụng" onPress={() => setBookingDraft({ voucher: code.trim().toUpperCase() })} />
    {current ? <Button label="Bỏ mã ưu đãi" secondary onPress={() => { setCode(''); setBookingDraft({ voucher: '' }); }} /> : null}</Card>
    {quote.isFetching ? <BookingNotice title="Đang kiểm tra điều kiện ưu đãi" loading /> : null}
    {quote.error ? <Card><T accessibilityRole="alert" style={{ color: colors.error }}>{bookingApiError(quote.error)}</T><Button label="Thử lại" secondary onPress={() => void quote.refetch()} /></Card> : null}
    {applied && quote.data ? <Card><T weight="semibold">Đã áp dụng {current}</T><QuotePrice quote={quote.data} /><T style={{ color: colors.muted }}>Báo giá tham khảo. Lượt và ngân sách chỉ được giữ khi tạo đặt phòng.</T></Card> : null}
  </TravelerScaffold>;
}

function PaymentMethod() {
  const { data, valid, canContinue, acceptedQuoteId, acceptPriceChange, isFetching, error, refetch, secondsLeft } = useActiveQuote();
  const state = useTravelerStore();
  const guestReady = Boolean(state.guestConfirmedKey && state.guestConfirmedKey === guestContextKey(state.selectedRoomId, state.checkIn, state.checkOut, state.adults, state.children, state.rooms, state.staySelection));
  const hotelId = data?.hotel.id;
  const methods = useQuery({ queryKey: ['payment-methods', state.session?.mode === 'api' ? state.session.userId : null, hotelId], queryFn: () => availablePaymentMethods(hotelId) });
  const [choice, setChoice] = useState<'PAY_AT_HOTEL' | 'SIMULATOR' | 'SEPAY'>('PAY_AT_HOTEL');
  const choiceAvailable = choice === 'PAY_AT_HOTEL' || (choice === 'SEPAY' ? methods.data?.sepay && data?.currency === 'VND' : methods.data?.simulator);
  return <TravelerScaffold editorial title="Phương thức thanh toán" back footer={<CheckoutFooter quote={valid ? data : undefined} disabled={!canContinue || !guestReady || !choiceAvailable} label="Tiếp tục · xác nhận" onPress={() => go('payment-confirm', { method: choice })} />}>
    {guestReady ? <BookingSteps stage={4} /> : null}
    {!guestReady ? <Card><T>Vui lòng xác nhận thông tin khách trước khi chọn thanh toán.</T><Button label="Thông tin khách" onPress={() => go('guest-info')} /></Card> : null}
    <QuoteState quote={data} valid={valid} loading={isFetching} error={error} retry={() => void refetch()} secondsLeft={secondsLeft} />
    <PriceChangeNotice quote={data} accepted={acceptedQuoteId === data?.quoteId} onAccept={acceptPriceChange} />
    {data && valid ? <><QuoteHotel quote={data} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Phương thức thanh toán" style={bookingStyles.group}>
        <BookingChoice title="Thanh toán tại khách sạn" detail="Chưa thu tiền trước. Thanh toán khi nhận phòng." checked={choice === 'PAY_AT_HOTEL'} onPress={() => setChoice('PAY_AT_HOTEL')} />
        {methods.data?.simulator ? <BookingChoice title="Cổng thanh toán mô phỏng" detail="Dành cho kiểm thử. Không thu tiền thật." checked={choice === 'SIMULATOR'} onPress={() => setChoice('SIMULATOR')} /> : null}
        {methods.data?.sepay && data.currency === 'VND' ? <BookingChoice title={methods.data.sepay === 'test' ? 'SePay · Thử nghiệm' : 'Chuyển khoản qua SePay'} detail={methods.data.sepay === 'test' ? 'Mô phỏng thanh toán trong SePay Test mode.' : 'Quét VietQR để chuyển khoản trong thời gian giữ phòng.'} checked={choice === 'SEPAY'} onPress={() => setChoice('SEPAY')} /> : null}
      </View>
      {methods.isLoading ? <BookingNotice title="Đang tải phương thức thanh toán" loading /> : null}
      {methods.isError ? <BookingNotice title="Chưa tải được các phương thức khác" tone="warning"><Button label="Thử lại" secondary onPress={() => void methods.refetch()} /></BookingNotice> : null}
      <Card><QuotePrice quote={data} /><T style={{ color: colors.muted }}>Số tiền được xác nhận trên máy chủ trước khi thanh toán.</T></Card></> : null}
  </TravelerScaffold>;
}

function Confirm() {
  const params = useLocalSearchParams<{ method?: string }>();
  const method = params.method === 'SIMULATOR' || params.method === 'SEPAY' ? params.method : 'PAY_AT_HOTEL';
  const state = useTravelerStore();
  const queryClient = useQueryClient();
  const guestReady = Boolean(state.guestConfirmedKey && state.guestConfirmedKey === guestContextKey(state.selectedRoomId, state.checkIn, state.checkOut, state.adults, state.children, state.rooms, state.staySelection));
  const { data, valid, canContinue, acceptedQuoteId, acceptPriceChange, isFetching, error: quoteError, refetch, secondsLeft } = useActiveQuote();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdBookingId, setCreatedBookingId] = useState('');
  const submit = async () => {
    if (!data || !canContinue || !guestReady || busy) return;
    setBusy(true); setError('');
    try {
      const booking = await createServerBooking({ quoteId: data.quoteId, roomId: data.roomId, checkIn: data.checkIn, checkOut: data.checkOut, adults: data.adults, children: data.children, roomCount: data.roomCount, guestName: state.guestName, guestEmail: state.guestEmail || state.profile.email, guestPhone: state.guestPhone || undefined, note: state.specialRequest || undefined, paymentMethod: method });
      setCreatedBookingId(booking.id);
      state.setServerBooking({ id: booking.id, code: booking.code, hotelName: data.hotel.name, roomName: data.room.name, checkIn: data.checkIn, checkOut: data.checkOut, totalAmount: booking.totalAmount, currency: booking.currency, status: booking.status });
      if (state.session?.mode === 'api') {
        const queryKey = ['my-server-bookings', state.session.userId] as const;
        queryClient.setQueryData<ServerBooking[]>(queryKey, (current = []) => [
          booking,
          ...current.filter((item) => item.id !== booking.id),
        ]);
        void queryClient.invalidateQueries({ queryKey });
      }
      if (method !== 'PAY_AT_HOTEL') {
        const payment = await initServerPayment(booking.id);
        go('payment-processing', { paymentId: payment.paymentId });
      } else {
        await initializePayAtHotel(booking.id, createIdempotencyKey());
        go('booking-confirmation', { bookingId: booking.id });
      }
    } catch (caught) {
      setError(bookingApiError(caught));
      if (isAxiosError(caught) && ['QUOTE_EXPIRED', 'PRICE_CHANGED', 'POLICY_CHANGED', 'ROOM_UNAVAILABLE', 'VOUCHER_CHANGED', 'VOUCHER_EXHAUSTED', 'VOUCHER_EXPIRED'].includes((caught.response?.data as { code?: string })?.code ?? '')) void refetch();
    } finally { setBusy(false); }
  };
  return <TravelerScaffold editorial title="Xác nhận đặt phòng" back footer={data && valid ? <CheckoutFooter
    quote={data} disabled={busy || !canContinue || !guestReady} label={busy ? 'Đang tạo đơn...' : 'Xác nhận đặt phòng'} onPress={() => void submit()} /> : undefined}>
    {guestReady ? <BookingSteps stage={4} /> : null}
    {!guestReady ? <Card><T>Chưa xác nhận thông tin khách cho kỳ lưu trú này.</T><Button label="Thông tin khách" onPress={() => go('guest-info')} /></Card> : null}
    <QuoteState quote={data} valid={valid} loading={isFetching} error={quoteError} retry={() => void refetch()} secondsLeft={secondsLeft} />
    <PriceChangeNotice quote={data} accepted={acceptedQuoteId === data?.quoteId} onAccept={acceptPriceChange} />
    {data && valid ? <>
      <QuoteHotel quote={data} />
      {guestReady ? <Card style={bookingStyles.panel}>
        <T accessibilityRole="header" weight="semibold" style={bookingStyles.heading}>Khách lưu trú</T>
        <T>{state.guestName}</T>
        <T style={bookingStyles.description}>{state.guestEmail || state.profile.email}</T>
        {state.guestPhone ? <T style={bookingStyles.description}>{state.guestPhone}</T> : null}
        {state.specialRequest ? <BookingLine label="Yêu cầu đặc biệt" value={state.specialRequest} /> : null}
        <Button label="Sửa thông tin khách" secondary onPress={() => go('guest-info')} />
      </Card> : null}
      <Card style={bookingStyles.panel}>
        <T accessibilityRole="header" weight="semibold" style={bookingStyles.heading}>Chi phí và thanh toán</T>
        <QuotePrice quote={data} />
        <T style={bookingStyles.description}>{method === 'SEPAY' ? 'Ứng dụng sẽ hiển thị hướng dẫn SePay sau khi giữ phòng.' : method === 'SIMULATOR' ? 'Cổng mô phỏng xác nhận kết quả sau khi tạo đơn.' : 'Thanh toán khi nhận phòng.'}</T>
      </Card>
    </> : null}
    {error ? <Card><T accessibilityRole="alert" style={{ color: colors.error }}>{error}</T><Button label="Xem lại báo giá" secondary onPress={() => go('booking-review')} /></Card> : null}
    {error && createdBookingId && method !== 'PAY_AT_HOTEL' ? <Button label="Thử lại khởi tạo thanh toán" disabled={busy} onPress={() => {
      setBusy(true); setError('');
      void initServerPayment(createdBookingId).then((payment) => go('payment-processing', { paymentId: payment.paymentId })).catch((caught: unknown) => setError(bookingApiError(caught))).finally(() => setBusy(false));
    }} /> : null}
  </TravelerScaffold>;
}

function Success() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const localId = useTravelerStore((state) => state.serverBooking?.id);
  const sessionId = useTravelerStore((state) => state.session?.mode === 'api' ? state.session.userId : '');
  const bookingId = params.bookingId ?? localId;
  const confirmation = useQuery({
    queryKey: ['on-site-booking-confirmation', sessionId, bookingId],
    queryFn: () => getServerBooking(bookingId!),
    enabled: Boolean(sessionId && bookingId),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const booking = confirmation.data;
  const verified = !confirmation.isFetching && !confirmation.isError && booking?.paymentMethod === 'PAY_AT_HOTEL'
    && ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(booking.status);

  return <TravelerScaffold editorial title={verified ? 'Đặt phòng đã được xác nhận' : 'Xác nhận đặt phòng'} back>
    {confirmation.isFetching ? <BookingNotice title="Đang kiểm tra đặt phòng" loading /> : null}
    {confirmation.isError ? <BookingNotice title="Chưa tải được thông tin đặt phòng" detail={bookingApiError(confirmation.error)} tone="danger">
      <Button label="Thử lại" secondary onPress={() => void confirmation.refetch()} />
    </BookingNotice> : null}
    {verified && booking ? <>
      <BookingNotice title={booking.latestPayment?.status === 'PAID' ? 'Đã thanh toán tại khách sạn' : 'Thanh toán tại khách sạn'} detail={booking.latestPayment?.status === 'PAID' ? undefined : 'Khách sạn sẽ thu tiền trực tiếp khi bạn nhận phòng.'} tone="success" />
      <Card style={bookingStyles.panel}>
        <T accessibilityRole="header" weight="display" style={bookingStyles.editorialTitle}>{booking.hotelNameSnapshot ?? booking.hotel?.name ?? 'Khách sạn'}</T>
        <T style={bookingStyles.description}>{booking.roomNameSnapshot}</T>
        <BookingLine label="Mã đặt phòng" value={booking.code} />
        <BookingLine label="Ngày lưu trú" value={`${dateLabel(booking.checkIn.slice(0, 10))} – ${dateLabel(booking.checkOut.slice(0, 10))}`} />
        <PriceRow label="Tổng tiền" amount={booking.totalAmount} currency={booking.currency} bold />
      </Card>
      {booking.qrAvailable ? <Button label="Xem mã QR nhận phòng" onPress={() => go('qr-ticket', { bookingId: booking.id })} /> : null}
      <Button label="Xem đơn đặt phòng" secondary onPress={() => go('booking-detail', { bookingId: booking.id })} />
    </> : !confirmation.isFetching && !confirmation.isError ? <BookingNotice title={booking ? 'Kiểm tra trạng thái đặt phòng' : 'Chưa có đơn đặt phòng vừa tạo'}>
      <Button label={booking ? 'Xem đơn đặt phòng' : 'Đặt phòng của tôi'} onPress={() => booking ? go('booking-detail', { bookingId: booking.id }) : go('my-bookings')} />
    </BookingNotice> : null}
  </TravelerScaffold>;
}

function PaymentResume({ bookingId, bookingStatus }: { bookingId: string; bookingStatus: string }) {
  const payment = useQuery({ queryKey: ['latest-payment', bookingId], queryFn: () => latestBookingPayment(bookingId), retry: false });
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  if (payment.isLoading) return <Card><T>Đang tải giao dịch...</T></Card>;
  if (payment.error || !payment.data) return <Card><T style={{ color: colors.muted }}>Chưa có giao dịch để kiểm tra.</T>{bookingStatus === 'PENDING_PAYMENT' ? <Button label={retrying ? 'Đang khởi tạo...' : 'Khởi tạo thanh toán'} disabled={retrying} onPress={() => {
    setRetrying(true); setRetryError('');
    void initServerPayment(bookingId).then((next) => go('payment-processing', { paymentId: next.paymentId })).catch((caught: unknown) => setRetryError(bookingApiError(caught))).finally(() => setRetrying(false));
  }} /> : null}{retryError ? <T accessibilityRole="alert" style={{ color: colors.error }}>{retryError}</T> : null}<Button label="Tải lại" secondary onPress={() => void payment.refetch()} /></Card>;
  const status = payment.data;
  return <Card>
    <T weight="semibold">Thanh toán · {status.reconciliationRequired ? 'Cần đối soát' : status.paymentStatus === 'REFUNDED' ? 'Đã hoàn toàn bộ' : status.paymentStatus === 'PARTIALLY_REFUNDED' ? 'Đã hoàn một phần' : status.bookingStatus === 'EXPIRED' ? 'Hết hạn giữ phòng' : status.paymentStatus === 'SUCCESS' ? 'Đã xác nhận' : status.paymentStatus === 'FAILED' ? 'Thất bại' : 'Đang xử lý'}</T>
    {status.reconciliationRequired ? <T accessibilityRole="alert" style={{ color: colors.orange }}>Giao dịch cần đối soát. Vui lòng liên hệ hỗ trợ.</T> : null}
    {['REFUNDED', 'PARTIALLY_REFUNDED'].includes(status.paymentStatus) ? <Button label="Xem yêu cầu hoàn tiền" secondary onPress={() => go('refund-request', { bookingId })} /> : <Button label="Kiểm tra trạng thái" secondary onPress={() => go('payment-processing', { paymentId: status.id })} />}
  </Card>;
}

function BookingStatus({ status }: { status: string }) {
  const t = useTravelerLanguage();
  const tone = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'REFUNDED'].includes(status) ? semantic.success
    : ['PENDING_PAYMENT', 'REFUND_PENDING'].includes(status) ? semantic.warning
    : ['EXPIRED', 'CANCELLED'].includes(status) ? semantic.danger : semantic.info;
  return <T weight="semibold" style={[bookingStyles.meta, {
    alignSelf: 'flex-start', color: tone.text, backgroundColor: tone.surface, paddingHorizontal: space.sm, paddingVertical: space.xs,
  }]}>{t(bookingStatusLabel(status))}</T>;
}

function LiveBookings({ detail = false }: { detail?: boolean }) {
  const t = useTravelerLanguage();
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const [filter, setFilter] = useState<BookingHistoryFilter>('ALL');
  const session = useTravelerStore((state) => state.session);
  const local = useTravelerStore((state) => state.serverBooking);
  const setServerBooking = useTravelerStore((state) => state.setServerBooking);
  const bookings = useQuery({
    queryKey: ['my-server-bookings', session?.mode === 'api' ? session.userId : ''],
    queryFn: async () => (await apiClient.get<ServerBooking[]>('/bookings', {
      params: { userId: session?.mode === 'api' ? session.userId : undefined },
    })).data,
    enabled: session?.mode === 'api' && !detail,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const selectedId = params.bookingId ?? local?.id;
  const bookingDetail = useQuery({
    queryKey: ['my-server-booking', selectedId],
    queryFn: () => getServerBooking(selectedId!),
    enabled: Boolean(detail && session?.mode === 'api' && selectedId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) =>
      query.state.data?.status === 'CONFIRMED' || query.state.data?.status === 'CHECKED_IN' ? 30_000 : false,
  });
  const refetch = detail ? bookingDetail.refetch : bookings.refetch;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && session?.mode === 'api' && (!detail || selectedId)) void refetch();
    });
    return () => listener.remove();
  }, [detail, refetch, selectedId, session?.mode]);
  const selected = bookingDetail.data;
  const missedCheckIn = selected?.status === 'CONFIRMED' && selected.checkIn.slice(0, 10) < todayInVietnam();
  const stayReminders = useStayReminders(detail ? selectedId : undefined);
  if (detail) return <TravelerScaffold editorial title="Chi tiết đặt phòng" back>
    {!selectedId ? <Card><T>Không tìm thấy mã booking cần xem.</T></Card> : bookingDetail.isLoading ? <T localized>Đang tải...</T> : bookingDetail.error ? <Card><T>{bookingApiError(bookingDetail.error)}</T><Button label="Thử lại" onPress={() => void bookingDetail.refetch()} /></Card> : selected ? <>
      <Card style={bookingStyles.panel}>
        <BookingStatus status={selected.status} />
        <T accessibilityRole="header" weight="display" style={bookingStyles.editorialTitle}>{selected.hotelNameSnapshot ?? selected.hotel?.name ?? local?.hotelName ?? 'Khách sạn'}</T>
        {selected.hotelAddressSnapshot ? <T style={bookingStyles.description}>{selected.hotelAddressSnapshot}</T> : null}
        <BookingLine label="Mã đặt phòng" value={selected.code} />
        <BookingLine label="Hạng phòng" value={`${selected.roomNameSnapshot} (${selected.roomTypeSnapshot})`} />
        <BookingLine label="Ngày lưu trú" value={`${dateLabel(selected.checkIn.slice(0, 10))} – ${dateLabel(selected.checkOut.slice(0, 10))} · ${selected.nights} ${t('đêm')}`} />
        <BookingLine label="Khách lưu trú" value={`${selected.adults} người lớn · ${selected.children} trẻ em · ${selected.roomCount} phòng`} />
        <PriceRow label="Tổng tiền" amount={selected.totalAmount} currency={selected.currency} bold />
        {selected.status === 'COMPLETED' ? (
          <Button
            label="Đánh giá khách sạn sau lưu trú"
            onPress={() => go('write-review', { bookingId: selected.id })}
          />
        ) : null}
        <T style={{ color: selected.status === 'EXPIRED' ? colors.error : colors.muted }}>{selected.status === 'EXPIRED' ? 'Thời hạn giữ phòng đã hết. Phòng đã được trả về kho; vui lòng chọn lại và lấy báo giá mới.' : selected.status === 'PENDING_PAYMENT' ? 'Phòng đang được giữ đến hạn thanh toán trên máy chủ.' : selected.paymentMethod === 'PAY_AT_HOTEL' && selected.latestPayment?.status !== 'PAID' ? 'Chờ chủ khách sạn xác nhận khoản thu tại chỗ.' : 'Đặt phòng đã được xử lý trên máy chủ.'}</T>
      </Card>
      <Card>
        <T localized weight="semibold">Thông tin khách lưu trú</T>
        <T>{selected.guestName}</T>
        <T>{selected.guestEmail}</T>
        {selected.guestPhone ? <T>{selected.guestPhone}</T> : null}
        {selected.note ? <T>Yêu cầu: {selected.note}</T> : null}
      </Card>
      <Card>
        <T localized weight="semibold">Nhắc lịch lưu trú</T>
        {stayReminders.isLoading ? <T style={{ color: colors.muted }}>Đang tải lịch nhắc...</T> : null}
        {stayReminders.isError ? <T style={{ color: colors.error }}>Không thể tải lịch nhắc.</T> : null}
        {stayReminders.data?.length ? stayReminders.data.map((reminder) => (
          <T key={reminder.id} style={{ color: colors.muted }}>
            {reminder.kind.startsWith('CHECK_IN') ? 'Nhận phòng' : 'Trả phòng'} ·
            {' '}{reminder.sentAt ? 'Đã gửi' : 'Sẽ gửi'} ·
            {' '}{dateLabel(reminder.scheduledAt.slice(0, 10))}
          </T>
        )) : !stayReminders.isLoading && !stayReminders.isError ? (
          <T style={{ color: colors.muted }}>Chưa đến thời điểm gửi nhắc lịch.</T>
        ) : null}
      </Card>
      <Card>
        <T localized weight="semibold">Thanh toán và chính sách</T>
        <T>Phương thức: {selected.paymentMethod === 'PAY_AT_HOTEL' ? 'Thanh toán tại khách sạn' : selected.paymentMethod === 'SEPAY' ? 'Chuyển khoản qua SePay' : 'Cổng thanh toán mô phỏng'}</T>
        <T>Trạng thái thanh toán: {selected.paymentMethod === 'PAY_AT_HOTEL' ? selected.latestPayment?.status === 'PAID' ? 'Đã thanh toán tại khách sạn' : 'Chờ xác nhận thu tại khách sạn' : selected.latestPayment?.status ?? 'Chưa phát sinh giao dịch'}</T>
        {selected.latestPayment?.reference ? <T>Mã giao dịch: {selected.latestPayment.reference}</T> : null}
        <T>Chính sách hủy: {selected.cancellationPolicySnapshot || 'Khách sạn chưa cung cấp'}</T>
      </Card>
      {session?.mode === 'api' && ['CONFIRMED', 'CHECKED_IN'].includes(selected.status) ?
        <TripWeatherCard bookingId={selected.id} userId={session.userId} /> : null}
      {session?.mode === 'api' && selected.status === 'CONFIRMED' ?
        <TravelPlannerCard key={session.userId + ':' + selected.id} bookingId={selected.id} /> : null}
      {selected.paymentDeadline ? <PaymentResume bookingId={selected.id} bookingStatus={selected.status} /> : null}
      {selected.qrAvailable && !missedCheckIn ? <Button label="Xem mã QR nhận phòng" onPress={() => go('qr-ticket', { bookingId: selected.id })} /> : null}
      {missedCheckIn ? <T style={{ color: colors.muted }}>Chủ khách sạn cần xác nhận bạn đã đến. Nếu bạn đã lưu trú, hãy gửi mã đặt phòng cho khách sạn để cập nhật.</T> : null}
      {selected.status === 'CHECKED_IN' ? <T style={{ color: colors.muted }}>Hệ thống sẽ tự cập nhật hoàn thành khi đến giờ trả phòng theo giờ Việt Nam.</T> : null}
      {selected.cancellation?.allowed ? <Button label="Xem chính sách và hủy đặt phòng" secondary onPress={() => go('cancel-booking', { bookingId: selected.id })} /> : null}
      {!selected.cancellation?.allowed && (selected.status === 'PENDING_PAYMENT' || selected.status === 'CONFIRMED') ? <T style={{ color: colors.error }}>Đã đến ngày nhận phòng nên booking không còn được phép hủy.</T> : null}
      {selected.status === 'CANCELLED' ? <Card><T localized weight="semibold">Thông tin hủy</T><T>Lý do: {selected.cancellationReason || 'Không có'}</T><T>Hoàn dự kiến: {money(selected.refundEstimate ?? '0', selected.currency)}</T></Card> : null}
      {['REFUND_PENDING', 'REFUNDED', 'CANCELLED'].includes(selected.status) ? <Button label="Theo dõi hoàn tiền" secondary onPress={() => go('refund-request', { bookingId: selected.id })} /> : null}
      {selected.status === 'COMPLETED' ? <Button label="Báo cáo khách sạn" secondary onPress={() => go('report-hotel', { bookingId: selected.id, hotelId: selected.hotelId })} /> : null}
      <Button label="Cập nhật trạng thái" secondary onPress={() => void bookingDetail.refetch()} />
      {selected.status === 'EXPIRED' ? <Button label="Tìm phòng khác" onPress={() => go('rooms')} /> : null}
      <Button label="Xem hóa đơn / biên nhận" secondary onPress={() => {
        setServerBooking({ id: selected.id, code: selected.code, hotelName: selected.hotelNameSnapshot ?? selected.hotel?.name ?? local?.hotelName ?? 'Khách sạn', roomName: selected.roomNameSnapshot, checkIn: selected.checkIn.slice(0, 10), checkOut: selected.checkOut.slice(0, 10), totalAmount: selected.totalAmount, currency: selected.currency, status: selected.status });
        go('invoice', { bookingId: selected.id });
      }} />
    </> : <Card><T localized>Không tìm thấy đơn đặt phòng.</T></Card>}
  </TravelerScaffold>;
  const sections = bookingHistorySections(bookings.data ?? [], filter);
  return <TravelerScaffold editorial title="Đặt phòng của tôi">
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', flexShrink: 0, gap: 8 }}>
      {BOOKING_HISTORY_FILTERS.map((item) => <Chip key={item.key} label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)} />)}
    </View>
    {bookings.isLoading ? <BookingNotice title="Đang tải đặt phòng" loading />
      : bookings.error ? <BookingNotice title="Chưa tải được đặt phòng" detail={bookingApiError(bookings.error)} tone="danger">
        <Button label="Thử lại" onPress={() => void bookings.refetch()} />
      </BookingNotice>
      : !bookings.data?.length ? <BookingNotice title="Chưa có đơn đặt phòng." />
      : !sections.length ? <BookingNotice title="Không có booking trong nhóm này." />
      : sections.map((section) => <View key={section.key} style={bookingStyles.group}>
      <SectionTitle title={section.label} action={`${section.items.length} booking`} />
      {section.items.map((item) => <Card style={bookingStyles.panel} key={item.id} onPress={() => {
        setServerBooking({ id: item.id, code: item.code, hotelName: item.hotelNameSnapshot ?? item.hotel?.name ?? 'Khách sạn', roomName: item.roomNameSnapshot, checkIn: item.checkIn.slice(0, 10), checkOut: item.checkOut.slice(0, 10), totalAmount: item.totalAmount, currency: item.currency, status: item.status });
        go('booking-detail', { bookingId: item.id });
      }}>
        <View style={bookingStyles.listHeading}>
          <T weight="semibold" style={bookingStyles.listTitle}>{item.hotelNameSnapshot ?? item.hotel?.name ?? 'Khách sạn'}</T>
          <BookingStatus status={item.status} />
        </View>
        <T style={bookingStyles.description}>{item.roomNameSnapshot}</T>
        <T style={bookingStyles.meta}>{dateLabel(item.checkIn.slice(0, 10))} – {dateLabel(item.checkOut.slice(0, 10))}</T>
        <View style={bookingStyles.divider} />
        <View style={bookingStyles.listHeading}>
          <T style={bookingStyles.meta}>{item.code}</T>
          <T weight="semibold" style={{ color: color.primary, fontVariant: ['tabular-nums'] }}>{money(item.totalAmount, item.currency)}</T>
        </View>
      </Card>)}
    </View>)}
  </TravelerScaffold>;
}

function LiveCancelBookingScreen() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const local = useTravelerStore((state) => state.serverBooking);
  const setServerBooking = useTravelerStore((state) => state.setServerBooking);
  const session = useTravelerStore((state) => state.session);
  const queryClient = useQueryClient();
  const bookingId = params.bookingId ?? local?.id;
  const [reason, setReason] = useState('');
  const booking = useQuery({
    queryKey: ['my-server-booking', bookingId],
    queryFn: () => getServerBooking(bookingId!),
    enabled: Boolean(bookingId),
    staleTime: 0,
  });
  const cancel = useMutation({
    mutationFn: () => cancelServerBooking(bookingId!, reason.trim()),
    onSuccess: (result) => {
      queryClient.setQueryData<ServerBooking>(['my-server-booking', bookingId], (current) => current ? {
        ...current,
        status: result.status,
        cancellationReason: result.reason,
        cancellationFee: result.cancellationFee,
        refundEstimate: result.refundEstimate,
        cancelledAt: result.cancelledAt,
        qrAvailable: false,
        cancellation: current.cancellation ? { ...current.cancellation, allowed: false } : undefined,
      } : current);
      void queryClient.invalidateQueries({ queryKey: ['my-server-bookings', session?.mode === 'api' ? session.userId : ''] });
      if (local?.id === result.bookingId) setServerBooking({ ...local, status: result.status });
    },
  });
  const selected = booking.data;
  if (cancel.data) return <TravelerScaffold title="Đã hủy đặt phòng" back>
    <Card><T weight="semibold">Booking {cancel.data.code} đã được hủy.</T><T>Kho phòng đã được trả lại để khách khác có thể đặt.</T><T>Phí hủy: {money(cancel.data.cancellationFee, cancel.data.currency)}</T><T>Hoàn tiền dự kiến: {money(cancel.data.refundEstimate, cancel.data.currency)}</T>{cancel.data.refundRequired ? <T style={{ color: colors.orange }}>Yêu cầu hoàn tiền sẽ được xử lý ở bước hoàn tiền.</T> : null}</Card>
    <Button label="Xem chi tiết booking" onPress={() => go('booking-detail', { bookingId: cancel.data.bookingId })} />
  </TravelerScaffold>;
  return <TravelerScaffold title="Hủy đặt phòng" back footer={<Button label={cancel.isPending ? 'Đang hủy...' : 'Xác nhận hủy'} disabled={!selected?.cancellation?.allowed || reason.trim().length < 3 || cancel.isPending} onPress={() => cancel.mutate()} />}>
    {!bookingId ? <Card><T>Không tìm thấy booking cần hủy.</T></Card> : booking.isLoading ? <T localized>Đang tải...</T> : booking.error ? <Card><T accessibilityRole="alert" style={{ color: colors.error }}>{bookingApiError(booking.error)}</T><Button label="Thử lại" onPress={() => void booking.refetch()} /></Card> : selected ? <>
      <Card><T weight="semibold">{selected.hotelNameSnapshot} · {selected.code}</T><T>{selected.roomNameSnapshot}</T><T>{dateLabel(selected.checkIn.slice(0, 10))} – {dateLabel(selected.checkOut.slice(0, 10))}</T><T>Tổng tiền: {money(selected.totalAmount, selected.currency)}</T></Card>
      <Card><T localized weight="semibold">Điều kiện hủy</T><T>Chỉ được hủy trước ngày nhận phòng.</T><T>Hạn hủy: hết ngày {selected.cancellation?.deadlineDate ? dateLabel(selected.cancellation.deadlineDate) : 'trước ngày check-in'}.</T><T>Phí hủy dự kiến: {money('0', selected.currency)}</T><T>Hoàn tiền dự kiến được máy chủ tính lại khi xác nhận.</T>{selected.cancellationPolicySnapshot ? <T>Chính sách: {selected.cancellationPolicySnapshot}</T> : null}</Card>
      {!selected.cancellation?.allowed ? <T accessibilityRole="alert" style={{ color: colors.error }}>Booking này không còn đủ điều kiện hủy.</T> : <Field label="Lý do hủy" value={reason} onChangeText={setReason} placeholder="Nhập ít nhất 3 ký tự" multiline />}
      {cancel.error ? <T accessibilityRole="alert" style={{ color: colors.error }}>{bookingApiError(cancel.error)}</T> : null}
    </> : null}
  </TravelerScaffold>;
}

export function LiveBookingFlow({ id }: { id: LiveScreen }) {
  if (id === 'booking-review') return <Review />;
  if (id === 'guest-info') return <Guest />;
  if (id === 'special-requests') return <Guest special />;
  if (id === 'voucher') return <Voucher />;
  if (id === 'price-breakdown') return <Breakdown />;
  if (id === 'payment-method') return <PaymentMethod />;
  if (id === 'payment-confirm') return <Confirm />;
  if (id === 'payment-processing') return <PaymentProcessing />;
  if (id === 'payment-success') return <PaymentSuccess />;
  if (id === 'payment-failed') return <PaymentFailed />;
  if (id === 'booking-confirmation') return <Success />;
  if (id === 'my-bookings') return <LiveBookings />;
  if (id === 'qr-ticket') return <LiveBookingConfirmationScreen />;
  if (id === 'cancel-booking') return <LiveCancelBookingScreen />;
  if (id === 'invoice') return <BookingInvoiceScreen />;
  return <LiveBookings detail />;
}
