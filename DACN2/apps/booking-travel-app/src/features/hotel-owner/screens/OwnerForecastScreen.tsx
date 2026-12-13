import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, Text, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { chart, color, radius, semantic, space, touchTarget, typography } from '@/theme';
import { apiClient } from '@/services/api-client';
import { useTravelerStore } from '@/features/traveler/store';
import { DashboardSheet, HotelPicker } from '../dashboard/DashboardFilters';
import { money, percent, useOwnerAnalytics } from '../dashboard/analytics';
import { forecastPeriod, useOwnerForecast, type ForecastActual, type ForecastFilter, type ForecastHistory, type OwnerForecast } from '../dashboard/forecast';
import { DASHBOARD_TIME_ZONE, OWNER_DASHBOARD_KEY, calendarDate } from '../dashboard/model';
import { responseStatus, useDashboardHotels } from '../dashboard/queries';
import { InfoCard, OwnerButton, OwnerScaffold, SectionTitle } from '../components';
import { ownerColors } from '../styles/tokens';

const formatDateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: DASHBOARD_TIME_ZONE });

function OccupancyChart({ data }: { data: OwnerForecast }) {
  return <InfoCard><SectionTitle>Công suất phòng dự báo</SectionTitle>
    <Text style={styles.note}>Đêm phòng đã đặt hợp lệ / đêm có thể bán · Điểm dự báo là ước lượng</Text>
    {data.points.map((point) => <View key={point.date} style={styles.row} accessibilityLabel={`${point.date}: ${percent(point.occupancyPercent)}, ${point.bookedNights} đêm đã đặt trên ${point.capacity} đêm có thể bán`}>
      <Text style={styles.date}>{point.date.slice(5)}</Text>
      <View style={styles.track}><View style={[styles.bookedBar, { width: `${point.capacity ? Math.min(100, 100 * point.bookedNights / point.capacity) : 0}%` }]} /><View style={[styles.forecastBar, { width: `${point.occupancyPercent ?? 0}%` }]} /></View>
      <Text style={styles.value}>{percent(point.occupancyPercent)}</Text>
    </View>)}
    <Text style={styles.note}>Navy biểu thị phần đã đặt. Phần còn lại trên thanh là dự báo. Khoảng thấp–cao cần kết quả kiểm định.</Text>
  </InfoCard>;
}

function CashChart({ data }: { data: OwnerForecast }) {
  const max = Math.max(1, ...data.points.map((point) => point.cashForecast ?? 0));
  return <InfoCard><SectionTitle>Tiền có thể thu từ booking hiện có</SectionTitle>
    <Text style={styles.note}>Chỉ booking chưa thu, trả tại khách sạn; phân theo ngày nhận phòng dự kiến. VND.</Text>
    {data.paymentCollectionRate === null ? <Text style={styles.muted}>Chưa đủ dữ liệu thu tiền để tính dự báo.</Text> : data.points.map((point) => <View key={point.date} style={styles.row}>
      <Text style={styles.date}>{point.date.slice(5)}</Text><View style={styles.track}><View style={[styles.cashBar, { width: `${100 * (point.cashForecast ?? 0) / max}%` }]} /></View>
      <Text style={styles.value}>{money(point.cashForecast)}</Text>
    </View>)}
    <Text style={styles.note}>Không gồm booking mới phát sinh sau lúc tính và không phải tiền đã thu.</Text>
  </InfoCard>;
}

export function OwnerForecastScreen({ initialHotelId, initialRoomId }: { initialHotelId?: string; initialRoomId?: string }) {
  const session = useTravelerStore((state) => state.session);
  const owner = session?.mode === 'api' && session.role === 'HOTEL_OWNER';
  const userId = session?.mode === 'api' ? session.userId : '';
  const sessionId = session?.mode === 'api' ? session.sessionId : '';
  const [filter, setFilter] = useState<ForecastFilter>(() => ({ ...forecastPeriod(14), hotelId: initialHotelId, roomId: initialRoomId }));
  const [sheet, setSheet] = useState<'hotels' | 'rooms' | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<string | null>(null);
  const client = useQueryClient();
  const query = useOwnerForecast(userId, sessionId, filter, owner);
  const hotels = useDashboardHotels(userId, sessionId, owner && sheet === 'hotels');
  const actualFilter = { dateFrom: (() => { const d = new Date(`${calendarDate(new Date())}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 29); return d.toISOString().slice(0, 10); })(), dateTo: calendarDate(new Date()), hotelId: filter.hotelId, roomId: filter.roomId, granularity: 'DAY' as const, timeZone: 'Asia/Ho_Chi_Minh' as const };
  const actual = useOwnerAnalytics(userId, sessionId, actualFilter, owner);
  const history = useQuery({ queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'forecast-history'], queryFn: async () => (await apiClient.get<ForecastHistory[]>('/owner/forecast/history')).data, enabled: owner });
  const comparison = useQuery({ queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'forecast-actual', selectedHistory], queryFn: async () => (await apiClient.get<ForecastActual>(`/owner/forecast/${selectedHistory}/actual`)).data, enabled: owner && Boolean(selectedHistory) });
  const saved = useQuery({ queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'forecast-saved', selectedHistory], queryFn: async () => (await apiClient.get<OwnerForecast>(`/owner/forecast/${selectedHistory}`)).data, enabled: owner && Boolean(selectedHistory) });
  const status = responseStatus(query.error);
  if (status === 401 || status === 403) return <Redirect href={(status === 401 ? '/auth/login' : '/owner-application/status') as Href} />;
  if (!owner) return <OwnerScaffold title="Dự báo công suất & doanh thu"><Text>Đăng nhập tài khoản Chủ khách sạn để xem dự báo.</Text><OwnerButton label="Đăng nhập" onPress={() => router.replace('/auth/login')} /></OwnerScaffold>;
  const refresh = async () => {
    setRefreshError(false);
    setRefreshing(true);
    try {
      const response = await apiClient.post<OwnerForecast>('/owner/forecast/refresh', null, { params: filter });
      client.setQueryData([OWNER_DASHBOARD_KEY, userId, sessionId, 'forecast', filter.hotelId ?? 'all', filter.roomId ?? 'all', filter.dateFrom, filter.dateTo], response.data);
      await history.refetch();
    } catch {
      setRefreshError(true);
    } finally { setRefreshing(false); }
  };
  const hotelName = query.data?.scope.hotelName ?? hotels.data?.pages.flatMap((page) => page.items).find((item) => item.id === filter.hotelId)?.name;
  return <OwnerScaffold title="Dự báo công suất & doanh thu" onRefresh={() => void query.refetch()} refreshing={query.isFetching && Boolean(query.data)}>
    <OwnerButton secondary label="‹ Quay lại" onPress={() => router.back()} />
    <ControlPressable accessibilityRole="button" onPress={() => setSheet('hotels')} style={styles.picker}><Text style={styles.heading}>{hotelName ?? (filter.hotelId ? 'Khách sạn đã chọn' : 'Tất cả khách sạn')} ⌄</Text></ControlPressable>
    {query.data?.scope.hotelId && query.data?.points.length ? <ControlPressable accessibilityRole="button" onPress={() => setSheet('rooms')} style={styles.picker}><Text style={styles.heading}>{filter.roomId ? actual.data?.roomOptions.find((room) => room.id === filter.roomId)?.name ?? 'Hạng phòng đã chọn' : 'Tất cả hạng phòng'} ⌄</Text></ControlPressable> : null}
    <InfoCard><SectionTitle>Kỳ dự báo · giờ Việt Nam</SectionTitle><View style={styles.periods}>{([7, 14, 30] as const).map((days) => <ControlPressable key={days} accessibilityRole="button" aria-pressed={filter.dateTo === forecastPeriod(days).dateTo} accessibilityState={{ selected: filter.dateTo === forecastPeriod(days).dateTo }} style={[styles.period, filter.dateTo === forecastPeriod(days).dateTo && styles.selected]} onPress={() => setFilter((old) => ({ ...old, ...forecastPeriod(days) }))}><Text style={styles.heading}>{days} ngày</Text></ControlPressable>)}</View><Text style={styles.muted}>{filter.dateFrom} – {filter.dateTo}</Text></InfoCard>
    {query.isPending ? <ActivityIndicator size="large" color={ownerColors.primary} accessibilityLabel="Đang tải dự báo" /> : null}
    {query.isError ? <InfoCard><Text accessibilityRole="alert" style={styles.error}>{status === 404 ? 'Khách sạn hoặc hạng phòng không thuộc tài khoản này.' : 'Không thể tải dự báo. Kiểm tra kết nối và thử lại.'}</Text><OwnerButton label="Thử lại" onPress={() => void query.refetch()} /></InfoCard> : null}
    {query.data ? <>
      <InfoCard><Text style={[styles.forecastStatus, query.data.status === 'INSUFFICIENT_DATA' && styles.insufficient]}>{query.data.status === 'INSUFFICIENT_DATA' ? 'Chưa đủ dữ liệu' : 'Ước lượng sơ bộ'}</Text><Text style={styles.muted}>Cập nhật lúc {formatDateTime(query.data.generatedAt)} · Dữ liệu tới {formatDateTime(query.data.dataAsOf)}</Text><Text style={styles.muted}>Hết hiệu lực lúc {formatDateTime(query.data.expiresAt)} · Mẫu lịch sử: {query.data.historicalValidDays} ngày</Text><Text style={styles.note}>Phiên bản phương pháp {query.data.version} · Độ chính xác chưa kiểm định · Chưa có khoảng dự báo.</Text>{refreshError ? <Text accessibilityRole="alert" style={styles.error}>Không thể làm mới dự báo. Vui lòng thử lại.</Text> : null}<OwnerButton secondary label={refreshing ? 'Đang làm mới...' : 'Làm mới dự báo'} disabled={refreshing} onPress={() => void refresh()} /></InfoCard>
      <InfoCard><SectionTitle>Tổng hợp kỳ dự báo</SectionTitle><Text style={styles.heading}>Công suất ước lượng: {percent(query.data.summary.occupancyPercent)}</Text><Text style={styles.muted}>Đã đặt {query.data.summary.bookedRoomNights} / có thể bán {query.data.summary.sellableRoomNights} đêm phòng</Text><Text style={styles.heading}>Giá trị lưu trú dự kiến: {money(query.data.summary.stayValue)}</Text><Text style={styles.note}>Theo đêm ở, từ giá booking đã chốt và giá hiệu lực cho phần dự kiến thêm. Không so trực tiếp với tiền đã thu.</Text><Text style={styles.heading}>Tiền có thể thu: {money(query.data.summary.cashForecast)}</Text><Text style={styles.note}>Từ booking trả tại khách sạn chưa thu; ước tính theo tỷ lệ đã thu trong lịch sử. Không phải khoản đã thu.</Text></InfoCard>
      <InfoCard><SectionTitle>Yếu tố được dùng</SectionTitle><Text style={styles.muted}>Có {query.data.historicalValidDays} ngày lịch sử có phòng bán · {query.data.summary.bookedRoomNights} đêm phòng đã đặt trong kỳ</Text><Text style={styles.muted}>Tỷ lệ hủy quan sát: {query.data.cancellationRate === null ? 'Chưa đủ mẫu' : percent(100 * query.data.cancellationRate)}</Text><Text style={styles.muted}>Tỷ lệ đã thu tại khách sạn: {query.data.paymentCollectionRate === null ? 'Chưa đủ mẫu' : percent(100 * query.data.paymentCollectionRate)} · {query.data.paymentSampleSize} lượt lưu trú</Text></InfoCard>
      <OccupancyChart data={query.data} /><CashChart data={query.data} />
      {actual.data ? <InfoCard><SectionTitle>Thực tế 30 ngày gần đây</SectionTitle><Text style={styles.heading}>Công suất: {percent(actual.data.summary.occupancyPercent)}</Text><Text style={styles.heading}>Đã thu: {money(actual.data.summary.collected)}</Text><Text style={styles.muted}>Đã hoàn: {money(actual.data.summary.refunded)} · Thu ròng: {money(actual.data.summary.netCollected)}</Text><Text style={styles.note}>Theo thời điểm giao dịch; khác kỳ dự báo phía trên.</Text></InfoCard> : null}
      <InfoCard><SectionTitle>Giới hạn dữ liệu</SectionTitle>{query.data.warnings.map((warning) => <Text key={warning} style={styles.note}>• {warning}</Text>)}</InfoCard>
    </> : null}
    {history.data?.length ? <InfoCard><SectionTitle>Dự báo đã lưu</SectionTitle>{history.data.map((item) => <OwnerButton key={item.id} secondary label={`${item.dateFrom} – ${item.dateTo} · ${formatDateTime(item.generatedAt)}`} onPress={() => setSelectedHistory(item.id)} />)}{selectedHistory ? <><Text style={styles.muted}>{saved.data ? `Ảnh chụp dự báo: ${percent(saved.data.summary.occupancyPercent)} công suất · giá trị lưu trú ${money(saved.data.summary.stayValue)} · tiền có thể thu ${money(saved.data.summary.cashForecast)}` : saved.isPending ? 'Đang tải bản dự báo đã lưu...' : 'Không thể tải bản dự báo đã lưu.'}</Text><Text style={styles.muted}>{comparison.data?.actual ? `Thực tế sau kỳ: ${percent(comparison.data.actual.occupancyPercent)} công suất · đã thu ${money(comparison.data.actual.collected)} · thu ròng ${money(comparison.data.actual.netCollected)}` : comparison.isPending ? 'Đang tải số thực tế...' : 'Kỳ chưa kết thúc hoặc chưa có số thực tế.'}</Text></> : null}</InfoCard> : null}
    {sheet === 'hotels' ? <HotelPicker items={hotels.data?.pages.flatMap((page) => page.items) ?? []} selected={filter.hotelId} loading={hotels.isFetching} error={hotels.isError} more={Boolean(hotels.hasNextPage)} choose={(hotelId) => { setFilter((old) => ({ ...old, hotelId, roomId: undefined })); setSheet(null); }} retry={() => void hotels.refetch()} loadMore={() => void hotels.fetchNextPage()} close={() => setSheet(null)} /> : null}
    {sheet === 'rooms' ? <DashboardSheet title="Chọn hạng phòng" close={() => setSheet(null)}><OwnerButton secondary label="Tất cả hạng phòng" onPress={() => { setFilter((old) => ({ ...old, roomId: undefined })); setSheet(null); }} />{query.data && filter.hotelId ? actual.data?.roomOptions.map((room) => <OwnerButton key={room.id} secondary label={room.name} onPress={() => { setFilter((old) => ({ ...old, roomId: room.id })); setSheet(null); }} />) : null}</DashboardSheet> : null}
  </OwnerScaffold>;
}

const styles = StyleSheet.create({
  forecastStatus: { alignSelf: "flex-start", ...typography.caption, fontFamily: typography.family.semibold, color: color.info, backgroundColor: semantic.info.surface, padding: space.sm, borderRadius: radius.md },
  insufficient: { color: color.warning, backgroundColor: semantic.warning.surface },
  muted: { color: ownerColors.muted, fontSize: 14, lineHeight: 21 },
  note: { color: ownerColors.muted, fontSize: 12, lineHeight: 19, marginTop: 5 },
  heading: { color: color.primary, ...typography.body, fontFamily: typography.family.semibold, marginVertical: space.xs },
  picker: { minHeight: touchTarget.standard, justifyContent: 'center', backgroundColor: color.surface, padding: space.md, borderRadius: radius.md, borderColor: color.borderControl, borderWidth: 1 },
  periods: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  period: { flex: 1, minHeight: touchTarget.standard, alignItems: 'center', justifyContent: 'center', padding: space.sm, backgroundColor: color.surfaceSubtle, borderRadius: radius.md, borderColor: color.border, borderWidth: 1 },
  selected: { borderColor: color.primary, backgroundColor: color.primarySoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36, borderTopWidth: 1, borderTopColor: color.border },
  date: { width: 38, color: ownerColors.muted, fontSize: 12 },
  value: { minWidth: 88, maxWidth: '44%', flexShrink: 1, textAlign: 'right', color: color.primary, ...typography.caption, fontFamily: typography.family.semibold, fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 8, backgroundColor: chart.grid, borderRadius: radius.sm, overflow: 'hidden' },
  forecastBar: { height: 8, backgroundColor: chart.comparison, position: 'absolute', left: 0, top: 0 },
  bookedBar: { height: 8, backgroundColor: ownerColors.primary, position: 'absolute', left: 0, top: 0, zIndex: 1 },
  cashBar: { height: 8, backgroundColor: ownerColors.primary },
  error: { color: ownerColors.danger },
});
