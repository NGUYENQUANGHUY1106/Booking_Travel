import { ActivityIndicator } from '@/components/feedback';
import { Text, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { InfoCard, OwnerButton } from '../components';
import { useOwnerDesktop } from '../navigation/OwnerWorkspace';
import { ownerColors } from '../styles/tokens';
import { formatDashboardDate, type OwnerDashboard } from './model';
import { dashboardStyles as s } from './styles';
import { useTravelerStore } from '@/features/traveler/store';
import { analyticsPeriod, money, percent, useOwnerAnalytics } from './analytics';

function Kpi({
  label,
  value,
  note,
  onPress,
}: {
  label: string;
  value: string;
  note: string;
  onPress?: () => void;
}) {
  const content = <>
    <Text style={s.kpiLabel}>{label}</Text>
    <Text style={s.kpiValue}>{value}</Text>
    <Text style={s.kpiNote}>{note}</Text>
  </>;
  const style = [s.kpi, onPress && s.featuredMetric];
  return onPress ? <ControlPressable
    accessibilityRole="button" accessibilityHint="Xem doanh thu"
    style={style} onPress={onPress}>
    {content}
  </ControlPressable> : <View style={style}>{content}</View>;
}

export function DashboardMetrics({ data, onRevenue }: { data: OwnerDashboard; onRevenue: () => void }) {
  const session = useTravelerStore((state) => state.session);
  const userId = session?.mode === 'api' ? session.userId : '';
  const sessionId = session?.mode === 'api' ? session.sessionId : '';
  const today =
    data.scope.dateFrom === data.scope.today &&
    data.scope.dateTo === data.scope.today;
  const filter = today
    ? { ...analyticsPeriod('MONTH'), hotelId: data.scope.hotel?.id }
    : { hotelId: data.scope.hotel?.id, dateFrom: data.scope.dateFrom, dateTo: data.scope.dateTo, granularity: 'DAY' as const, timeZone: 'Asia/Ho_Chi_Minh' as const };
  const analytics = useOwnerAnalytics(userId, sessionId, filter, session?.mode === 'api' && session.role === 'HOTEL_OWNER', 30_000);
  const diff = data.bookings.difference;
  const number = new Intl.NumberFormat('vi-VN');
  return (
    <View style={s.grid}>
      <Kpi
        label={today ? 'Đặt phòng hôm nay' : 'Đặt phòng trong kỳ'}
        value={number.format(data.bookings.count)}
        note={`${diff > 0 ? '+' : ''}${number.format(diff)} so với ${today ? 'hôm qua' : 'kỳ trước'} · tạo mới`}
      />
      <Kpi label="Lấp đầy" value={analytics.data ? percent(analytics.data.summary.occupancyPercent) : '—'} note={`Đêm đã bán / đêm có thể bán · ${today ? 'tháng này' : 'kỳ đã chọn'}`} />
      <Kpi
        label={today ? 'Doanh thu đặt phòng tháng này' : 'Doanh thu đặt phòng trong kỳ'}
        value={analytics.data ? money(analytics.data.summary.bookedValue) : '—'}
        note={analytics.data ? 'Theo ngày đặt · Đã thu: ' + money(analytics.data.summary.collected) : 'Theo ngày đặt · Chỉ tính đơn đã xác nhận'}
        onPress={onRevenue}
      />

    </View>
  );
}

export function CashFlowRows({ points, emptyLabel, daily = false }: {
  points: { label: string; netCollected: number }[];
  emptyLabel: string;
  daily?: boolean;
}) {
  const maximum = Math.max(1, ...points.map(({ netCollected }) => Math.abs(netCollected)));
  return <View>
    {points.map(({ label, netCollected }) => <View key={label} style={s.chartRow}
      accessible accessibilityRole="image" accessibilityLabel={`${label}. ${money(netCollected)}`}>
      <Text style={s.chartDate}>{daily ? formatDashboardDate(label).slice(0, 5) : label}</Text>
      <View style={s.chartTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.chartBar, netCollected < 0 && s.chartNegative, { width: `${Math.abs(netCollected) / maximum * 100}%` }]} />
      </View>
      <Text style={s.chartValue}>{money(netCollected)}</Text>
    </View>)}
    {points.every((point) => point.netCollected === 0) ? <Text style={s.caption}>{emptyLabel}</Text> : null}
  </View>;
}

export function DashboardSections({
  data,
  onManageHotels,
  onAddRoom,
  onPricing,
  onRevenue,
  addRoomDisabledReason,
  addRoomHelp,
}: {
  data: OwnerDashboard;
  onManageHotels: () => void;
  onAddRoom: () => void;
  onPricing: () => void;
  onRevenue: () => void;
  addRoomDisabledReason?: string;
  addRoomHelp: string;
}) {
  const session = useTravelerStore((state) => state.session);
  const desktop = useOwnerDesktop();
  const end = new Date(`${data.scope.today}T00:00:00Z`);
  const start = new Date(end.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  const series = useOwnerAnalytics(
    session?.mode === 'api' ? session.userId : '',
    session?.mode === 'api' ? session.sessionId : '',
    { hotelId: data.scope.hotel?.id, dateFrom: start, dateTo: data.scope.today, granularity: 'DAY', timeZone: 'Asia/Ho_Chi_Minh' },
    session?.mode === 'api' && session.role === 'HOTEL_OWNER',
  );
  return <>
    <View style={desktop ? s.columns : s.section}>
      <InfoCard style={[s.summaryPanel, s.daily]}>
        <Text accessibilityRole="header" style={s.heading}>Cần xử lý hôm nay</Text>
        <Text style={s.caption}>{formatDashboardDate(data.actions.date)} · Giờ Việt Nam</Text>
        <View style={[s.row, s.ruledRow]}><Text style={s.rowLabel}>Nhận phòng</Text><Text style={s.rowValue}>{data.actions.arrivals.toLocaleString('vi-VN')} đặt phòng</Text></View>
        <View style={[s.row, s.ruledRow]}><Text style={s.rowLabel}>Trả phòng</Text><Text style={s.rowValue}>{data.actions.departures.toLocaleString('vi-VN')} đặt phòng</Text></View>
        <View style={[s.row, s.ruledRow]}><Text style={s.rowLabel}>Yêu cầu hỗ trợ</Text><Text style={s.rowValue}>Chưa có số liệu</Text></View>
      </InfoCard>
      <InfoCard style={s.chartPanel}>
        <View style={s.row}>
          <Text accessibilityRole="header" style={s.heading}>Dòng tiền ròng 7 ngày</Text>
          <ControlPressable accessibilityRole="button" onPress={onRevenue} style={s.linkTouch}><Text style={s.link}>Xem chi tiết</Text></ControlPressable>
        </View>
        <Text style={s.caption}>Khoản thu trừ khoản hoàn · VND</Text>
        {series.isError ? <>
          <Text accessibilityRole="alert" style={s.error}>Không thể tải doanh thu.</Text>
          <OwnerButton secondary label="Thử lại doanh thu" onPress={() => void series.refetch()} />
        </> : series.data ? <CashFlowRows points={series.data.points} daily emptyLabel="Chưa có giao dịch đã thu hoặc hoàn trong 7 ngày." />
          : <View style={s.chartUnavailable}><ActivityIndicator color={ownerColors.primary} accessibilityLabel="Đang tải doanh thu" /></View>}
      </InfoCard>
    </View>
    <InfoCard>
      <Text accessibilityRole="header" style={s.heading}>Quản lý chỗ ở</Text>
      <View style={s.shortcuts}>
        <View style={s.shortcut}><OwnerButton label="Quản lý chỗ ở" secondary onPress={onManageHotels} /></View>
        <View style={s.shortcut}><OwnerButton label="Thêm phòng" secondary disabled={Boolean(addRoomDisabledReason)} onPress={onAddRoom} /></View>
        <View style={s.shortcut}><OwnerButton label="Cập nhật giá" secondary onPress={onPricing} /></View>
      </View>
      <Text style={s.caption}>{addRoomDisabledReason ?? addRoomHelp}</Text>
    </InfoCard>
    <View testID="owner-dashboard-ai" style={s.ai}>
      <Text style={s.aiTitle}>Gợi ý AI</Text>
      <Text style={s.body}>Chưa có gợi ý cho khách sạn của bạn.</Text>
    </View>
    <View style={s.section}>
      <Text style={s.caption}>{data.summary.hotelCount} khách sạn · {data.summary.roomCount} phòng · {data.summary.upcomingBookings} đặt phòng sắp đến · {data.summary.currentGuests} khách đang lưu trú</Text>
      <Text style={s.caption}>Điểm đánh giá tổng hợp chưa có dữ liệu.</Text>
      <Text style={s.caption}>Cập nhật {new Date(data.updatedAt).toLocaleString('vi-VN', { timeZone: data.scope.timeZone })}</Text>
    </View>
  </>;
}

export function DashboardSkeleton() {
  return (
    <View
      testID="owner-dashboard-loading"
      accessibilityLabel="Đang tải tổng quan"
      style={s.section}
    >
      <View style={s.loading} />
      <View style={s.grid}>
        {[1, 2, 3, 4].map((n) => (
          <View key={n} style={s.kpi} />
        ))}
      </View>
      <View style={[s.loading, { height: 148 }]} />
      <ActivityIndicator color={ownerColors.modernPrimary} />
    </View>
  );
}

export function DashboardNoHotel({ onCreateHotel }: { onCreateHotel: () => void }) {
  return (
    <View testID="owner-dashboard-empty" style={s.empty}>
      <View style={s.emptyContent}>
        <Text style={s.emptyTitle}>Bạn chưa có khách sạn nào</Text>
        <Text style={s.body}>
          Khách sạn của bạn sẽ xuất hiện tại đây sau khi được tạo.
        </Text>
        <OwnerButton label="Tạo khách sạn" onPress={onCreateHotel} />
      </View>
    </View>
  );
}
