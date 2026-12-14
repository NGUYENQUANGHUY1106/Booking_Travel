import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, Text, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { color, radius, semantic, space, touchTarget, typography } from '@/theme';
import { useTravelerStore } from '@/features/traveler/store';
import { DashboardSheet, HotelPicker } from '../dashboard/DashboardFilters';
import { CashFlowRows } from '../dashboard/DashboardPanels';
import { WizardField } from '../hotels/wizard-ui';
import { calendarDate, validDateRange } from '../dashboard/model';
import { responseStatus, useDashboardHotels } from '../dashboard/queries';
import { analyticsPeriod, money, percent, useOwnerAnalytics, type AnalyticsFilter, type AnalyticsGranularity, type OwnerAnalytics } from '../dashboard/analytics';
import { InfoCard, OwnerButton, OwnerScaffold, SectionTitle } from '../components';
import { ownerColors } from '../styles/tokens';

const PERIODS: { value: AnalyticsGranularity; label: string }[] = [
  { value: 'DAY', label: 'Ngày' }, { value: 'WEEK', label: 'Tuần' },
  { value: 'MONTH', label: 'Tháng' }, { value: 'YEAR', label: 'Năm' },
];

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return <View style={styles.metric} accessible accessibilityLabel={`${label}: ${value}. ${note ?? ''}`}>
    <Text style={styles.muted}>{label}</Text><Text style={styles.value}>{value}</Text>
    {note ? <Text style={styles.note}>{note}</Text> : null}
  </View>;
}

function Series({ data }: { data: OwnerAnalytics }) {
  return <InfoCard>
    <SectionTitle>Dòng tiền ròng theo kỳ</SectionTitle>
    <Text style={styles.note}>Khoản thu trừ khoản hoàn theo ngày giao dịch · VND</Text>
    <CashFlowRows points={data.points} emptyLabel="Chưa có giao dịch đã thu hoặc hoàn trong kỳ." />
  </InfoCard>;
}

function RevenueContent({ data }: { data: OwnerAnalytics }) {
  return <>
    <InfoCard style={styles.feature}>
      <SectionTitle>Dòng tiền đặt phòng</SectionTitle>
      <View style={styles.grid}>
        <Metric label="Đã thu" value={money(data.summary.collected)} note="Tại khách sạn và online" />
        <Metric label="Đã hoàn" value={money(data.summary.refunded)} />
        <Metric label="Dòng tiền ròng" value={money(data.summary.netCollected)} note="Khoản thu trừ khoản hoàn" />
      </View>
    </InfoCard>
    <View style={styles.grid}>
      <Metric label="Doanh thu đặt phòng" value={money(data.summary.bookedValue)} note="Theo ngày đặt · Chỉ tính đơn đã xác nhận, đang lưu trú và hoàn thành" />
      <Metric label="Công suất phòng" value={percent(data.summary.occupancyPercent)} note="Đêm đã bán / đêm có thể bán" />
      <Metric label="Giá phòng bình quân" value={money(data.summary.adr)} note="Giá trị đặt / đêm phòng đã bán" />
    </View>
    <Series data={data} />
    <OwnerButton secondary label="Xem phân tích khách sạn" onPress={() => router.push({ pathname: '/hotel-owner/screen/[id]', params: { id: 'analytics', ...(data.scope.hotelId ? { hotelId: data.scope.hotelId } : {}), ...(data.scope.roomId ? { roomId: data.scope.roomId } : {}), dateFrom: data.scope.dateFrom, dateTo: data.scope.dateTo, granularity: data.scope.granularity } })} />
  </>;
}

function AnalyticsContent({ data }: { data: OwnerAnalytics }) {
  return <>
    <OwnerButton secondary label="Xem dự báo công suất và doanh thu" onPress={() => router.push({ pathname: '/hotel-owner/screen/[id]', params: { id: 'forecast', ...(data.scope.hotelId ? { hotelId: data.scope.hotelId } : {}), ...(data.scope.roomId ? { roomId: data.scope.roomId } : {}) } })} />
    <View style={styles.grid}>
      <Metric label="Công suất phòng" value={percent(data.summary.occupancyPercent)} note={`${data.summary.soldRoomNights} / ${data.summary.sellableRoomNights} đêm phòng`} />
      <Metric label="Giá phòng bình quân/đêm" value={money(data.summary.adr)} />
      <Metric label="Tỷ lệ hủy" value={percent(data.summary.cancellationPercent)} note={`${data.summary.cancelledCount} / ${data.summary.bookingCount} lượt đặt`} />
    </View>
    <Series data={data} />
    <InfoCard><SectionTitle>Hiệu quả theo hạng phòng</SectionTitle>
      {data.rooms.length ? data.rooms.map((room) => <View key={room.id} style={styles.roomRow}>
        <Text style={styles.value}>{room.name}</Text>
        <Text style={styles.muted}>Dòng tiền ròng: {money(room.netCollected)}</Text>
        <Text style={styles.muted}>Công suất: {percent(room.occupancyPercent)} · Giá bình quân: {money(room.adr)}</Text>
      </View>) : <Text style={styles.muted}>Khách sạn chưa có hạng phòng.</Text>}
    </InfoCard>
    <Text style={styles.note}>Điểm đánh giá tổng hợp chưa có dữ liệu.</Text>
    <Text style={styles.note}>Công suất của các kỳ cũ dựa trên tồn phòng hiện tại. Giá phòng bình quân dùng giá trị booking đã chốt khi chưa có phần tách tiền phòng.</Text>
  </>;
}

export function OwnerAnalyticsScreen({ mode, initialHotelId, initialRoomId, initialRange, initialGranularity }: { mode: 'revenue' | 'analytics'; initialHotelId?: string; initialRoomId?: string; initialRange?: { dateFrom: string; dateTo: string }; initialGranularity?: string }) {
  const session = useTravelerStore((state) => state.session);
  const userId = session?.mode === 'api' ? session.userId : '';
  const sessionId = session?.mode === 'api' ? session.sessionId : '';
  const enabled = session?.mode === 'api' && session.role === 'HOTEL_OWNER';
  const [filter, setFilter] = useState<AnalyticsFilter>(() => ({
    ...analyticsPeriod('MONTH'),
    ...(initialRange && validDateRange(initialRange.dateFrom, initialRange.dateTo) ? { ...initialRange, granularity: PERIODS.find((period) => period.value === initialGranularity)?.value ?? 'DAY' as const } : {}),
    hotelId: initialHotelId, roomId: initialRoomId,
  }));
  const [sheet, setSheet] = useState<'hotels' | 'dates' | 'rooms' | null>(null);
  const [from, setFrom] = useState(filter.dateFrom);
  const [to, setTo] = useState(filter.dateTo);
  const [dateError, setDateError] = useState('');
  const query = useOwnerAnalytics(userId, sessionId, filter, enabled);
  const hotels = useDashboardHotels(userId, sessionId, enabled && sheet === 'hotels');
  const refresh = query.refetch;
  useFocusEffect(useCallback(() => { if (enabled) void refresh(); }, [enabled, refresh]));
  const hotelName = query.data?.scope.hotelName ?? hotels.data?.pages.flatMap((page) => page.items).find((item) => item.id === filter.hotelId)?.name;
  const applyDates = () => {
    if (!validDateRange(from, to) || (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 >= 366) {
      setDateError('Chọn khoảng ngày hợp lệ, tối đa 366 ngày.'); return;
    }
    setFilter((old) => ({ ...old, dateFrom: from, dateTo: to })); setDateError(''); setSheet(null);
  };
  const authStatus = responseStatus(query.error);
  if (authStatus === 401 || authStatus === 403)
    return <Redirect href={(authStatus === 401 ? '/auth/login' : '/owner-application/status') as Href} />;
  if (!enabled) return <OwnerScaffold title="Phân tích khách sạn"><Text style={styles.muted}>Đăng nhập bằng tài khoản Chủ khách sạn để xem dữ liệu.</Text><OwnerButton label="Đăng nhập" onPress={() => router.replace('/auth/login')} /></OwnerScaffold>;
  return <OwnerScaffold title={mode === 'revenue' ? 'Doanh thu' : 'Phân tích khách sạn'} onRefresh={() => void refresh()} refreshing={query.isFetching && Boolean(query.data)}>
    <OwnerButton secondary label="‹ Quay lại" onPress={() => router.back()} />
    <View style={styles.grid}><ControlPressable accessibilityRole="button" onPress={() => setSheet('hotels')} style={styles.filter}><Text style={styles.value}>{hotelName ?? (filter.hotelId ? 'Khách sạn đã chọn' : 'Tất cả khách sạn')} ⌄</Text></ControlPressable>
    {query.data?.roomOptions.length ? <ControlPressable accessibilityRole="button" onPress={() => setSheet('rooms')} style={styles.filter}><Text style={styles.value}>{filter.roomId ? query.data.roomOptions.find((room) => room.id === filter.roomId)?.name ?? 'Hạng phòng đã chọn' : 'Tất cả hạng phòng'} ⌄</Text></ControlPressable> : null}</View>
    <InfoCard><SectionTitle>Kỳ thống kê</SectionTitle><View style={styles.periods}>{PERIODS.map((period) => <ControlPressable key={period.value} accessibilityRole="button" accessibilityState={{ selected: filter.granularity === period.value }} aria-pressed={filter.granularity === period.value} onPress={() => setFilter((old) => ({ ...analyticsPeriod(period.value), hotelId: old.hotelId, roomId: old.roomId }))} style={[styles.period, filter.granularity === period.value && styles.periodActive]}><Text style={[styles.periodText, filter.granularity === period.value && styles.periodTextActive]}>{period.label}</Text></ControlPressable>)}</View>
      <ControlPressable accessibilityRole="button" onPress={() => { setFrom(filter.dateFrom); setTo(filter.dateTo); setSheet('dates'); }}><Text style={styles.link}>{filter.dateFrom} – {filter.dateTo} · Chọn ngày</Text></ControlPressable>
    </InfoCard>
    {query.isPending ? <ActivityIndicator accessibilityLabel="Đang tải thống kê" size="large" color={ownerColors.primary} /> : null}
    {query.isError ? <InfoCard><Text accessibilityRole="alert" style={styles.error}>{responseStatus(query.error) === 400 ? 'Khoảng ngày hoặc tiền tệ không được hỗ trợ. Báo cáo hiện chỉ hỗ trợ VND.' : responseStatus(query.error) === 404 ? 'Khách sạn hoặc phòng không còn thuộc tài khoản này.' : 'Không thể tải thống kê. Kiểm tra kết nối và thử lại.'}</Text><OwnerButton label="Thử lại" onPress={() => void refresh()} /></InfoCard> : null}
    {query.data && !query.isError ? <>
      {!query.data.rooms.length ? <InfoCard><Text style={styles.muted}>Chưa có khách sạn hoặc hạng phòng để thống kê.</Text><OwnerButton secondary label="Quản lý chỗ ở" onPress={() => router.push('/hotel-owner/hotels')} /></InfoCard> : null}
      {mode === 'revenue' ? <RevenueContent data={query.data} /> : <AnalyticsContent data={query.data} />}
      <Text style={styles.note}>Cập nhật {new Date(query.data.asOf).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} · VND</Text>
    </> : null}
    {sheet === 'hotels' ? <HotelPicker items={hotels.data?.pages.flatMap((page) => page.items) ?? []} selected={filter.hotelId} loading={hotels.isFetching} error={hotels.isError} more={Boolean(hotels.hasNextPage)} choose={(hotelId) => { setFilter((old) => ({ ...old, hotelId, roomId: undefined })); setSheet(null); }} retry={() => void hotels.refetch()} loadMore={() => void hotels.fetchNextPage()} close={() => setSheet(null)} /> : null}
    {sheet === 'rooms' ? <DashboardSheet title="Chọn hạng phòng" close={() => setSheet(null)}><OwnerButton secondary label="Tất cả hạng phòng" onPress={() => { setFilter((old) => ({ ...old, roomId: undefined })); setSheet(null); }} />{query.data?.roomOptions.map((room) => <OwnerButton key={room.id} secondary label={room.name} onPress={() => { setFilter((old) => ({ ...old, roomId: room.id })); setSheet(null); }} />)}</DashboardSheet> : null}
    {sheet === 'dates' ? <DashboardSheet title="Chọn khoảng ngày" close={() => setSheet(null)}><Text style={styles.muted}>Giờ Việt Nam · YYYY-MM-DD</Text><WizardField label="Từ ngày" value={from} onChange={setFrom} placeholder="YYYY-MM-DD" /><WizardField label="Đến ngày" value={to} onChange={setTo} placeholder="YYYY-MM-DD" />{dateError ? <Text accessibilityRole="alert" style={styles.error}>{dateError}</Text> : null}<OwnerButton label="Áp dụng" onPress={applyDates} /><OwnerButton secondary label="Hôm nay" onPress={() => { const today = calendarDate(new Date()); setFilter((old) => ({ ...old, dateFrom: today, dateTo: today })); setSheet(null); }} /></DashboardSheet> : null}
  </OwnerScaffold>;
}

const styles = StyleSheet.create({
  filter: { flexGrow: 1, flexBasis: 180, minHeight: touchTarget.standard, justifyContent: 'center', backgroundColor: color.surface, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: color.borderControl },
  muted: { ...typography.label, color: color.muted, fontFamily: typography.family.regular },
  note: { ...typography.caption, color: color.muted, fontFamily: typography.family.regular },
  value: { ...typography.body, color: color.primary, fontFamily: typography.family.semibold, fontVariant: ['tabular-nums'] },
  feature: { borderLeftColor: color.accent, borderLeftWidth: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  metric: { flexGrow: 1, flexBasis: 164, minWidth: 0, backgroundColor: color.surface, borderRadius: radius.md, borderColor: color.border, borderWidth: 1, padding: space.md, gap: space.xs },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginVertical: space.sm },
  period: { flex: 1, flexBasis: 55, alignItems: 'center', justifyContent: 'center', minHeight: touchTarget.standard, borderRadius: radius.md, backgroundColor: color.surfaceSubtle },
  periodActive: { backgroundColor: color.primary },
  periodText: { color: color.primary, fontFamily: typography.family.semibold },
  periodTextActive: { color: color.primaryForeground },
  link: { ...typography.label, color: color.primary, paddingVertical: space.sm, fontFamily: typography.family.semibold },
  roomRow: { paddingVertical: space.md, borderTopColor: color.border, borderTopWidth: 1, gap: space.xs },
  error: { ...typography.label, color: semantic.danger.text },
});
