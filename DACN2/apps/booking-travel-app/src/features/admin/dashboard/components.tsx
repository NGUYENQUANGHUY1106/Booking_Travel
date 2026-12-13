import { breakpoint, chart, color, interaction, radius, space, touchTarget, typography } from '@/theme';
import { ControlPressable } from '@/components/control';
import { Asset } from 'expo-asset';
import type { Href } from 'expo-router';
import { router, usePathname } from 'expo-router';
import { ActivityIndicator } from '@/components/feedback';
import { ScrollView, StyleSheet, Text, type TextProps, View, useWindowDimensions } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { useFraudSummary } from '../fraud/api';

import { ADMIN_COLORS, ADMIN_FONT } from '../theme';
import type { AdminDestination, DailyRevenue, DashboardKpi, PendingTask, RecentActivity } from './types';

const adminSectionHref = (section: string): Href =>
  ({ pathname: '/admin/[section]', params: { section } }) as unknown as Href;

export const ADMIN_NAVIGATION: { id: 'overview' | AdminDestination; label: string; mobileLabel?: string; icon: number; href: Href }[] = [
  { id: 'overview', label: 'Tổng quan', icon: require('../assets/overview.svg'), href: '/admin' as Href },
  { id: 'users', label: 'Người dùng', icon: require('../assets/users.svg'), href: adminSectionHref('users') },
  { id: 'ownerVerification', label: 'Xác minh chủ KS', icon: require('../assets/owner-verification.svg'), href: adminSectionHref('owner-verification') },
  { id: 'hotelModeration', label: 'Duyệt khách sạn', mobileLabel: 'Duyệt chỗ ở', icon: require('../assets/hotel-moderation.svg'), href: adminSectionHref('hotel-moderation') },
  { id: 'hotels', label: 'Quản lý khách sạn', mobileLabel: 'Khách sạn', icon: require('../assets/hotel-moderation.svg'), href: adminSectionHref('hotels') },
  { id: 'bookings', label: 'Đặt phòng', icon: require('../assets/bookings.svg'), href: adminSectionHref('bookings') },
  { id: 'payments', label: 'Thanh toán', icon: require('../assets/payments.svg'), href: adminSectionHref('payments') },
  { id: 'reviews', label: 'Đánh giá & báo cáo', icon: require('../assets/reviews.svg'), href: adminSectionHref('reviews') },
  { id: 'promotions', label: 'Ưu đãi', icon: require('../assets/promotions.svg'), href: adminSectionHref('promotions') },
  { id: 'analytics', label: 'Phân tích', icon: require('../assets/analytics.svg'), href: adminSectionHref('analytics') },
  { id: 'fraud', label: 'Cảnh báo AI', icon: require('../assets/fraud.svg'), href: adminSectionHref('fraud') },
  { id: 'audit', label: 'Nhật ký', icon: require('../assets/audit.svg'), href: adminSectionHref('audit') },
];

const API_NAVIGATION = new Set(['overview', 'users', 'ownerVerification', 'hotelModeration', 'hotels', 'bookings', 'payments', 'reviews', 'promotions', 'analytics', 'fraud', 'audit']);

export function isAdminDestinationAvailable(destination: AdminDestination | 'overview', apiMode: boolean) {
  return !apiMode || API_NAVIGATION.has(destination);
}

export function adminSectionFromPath(pathname: string): 'overview' | AdminDestination {
  const segments = pathname.split('/').filter(Boolean);
  const section = segments[1] === 'detail' ? segments[2] : segments[1];
  switch (section) {
    case 'users': return 'users';
    case 'owner-verification': return 'ownerVerification';
    case 'hotel-moderation': return 'hotelModeration';
    case 'hotels': return 'hotels';
    case 'bookings': return 'bookings';
    case 'payments':
    case 'refunds': return 'payments';
    case 'reviews':
    case 'reports': return 'reviews';
    case 'promotions':
    case 'voucher': return 'promotions';
    case 'analytics': return 'analytics';
    case 'fraud': return 'fraud';
    case 'audit': return 'audit';
    default: return 'overview';
  }
}

export function adminTitleFromPath(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  const section = segments[1] === 'detail' ? segments[2] : segments[1];
  if (segments[1] === 'detail') {
    const detailTitles: Record<string, string> = {
      users: 'Chi tiết người dùng', 'owner-verification': 'Hồ sơ chủ KS', 'hotel-moderation': 'Chi tiết chỗ ở',
      hotels: 'Chi tiết khách sạn', bookings: 'Chi tiết đặt phòng', payments: 'Chi tiết thanh toán', refunds: 'Chi tiết hoàn tiền',
      reports: 'Chi tiết báo cáo', fraud: 'Chi tiết cảnh báo',
    };
    return detailTitles[section] ?? 'Chi tiết';
  }
  if (section === 'hotels') return 'Quản lý chỗ ở';
  if (section === 'voucher') return 'Ưu đãi';
  const active = ADMIN_NAVIGATION.find((item) => item.id === adminSectionFromPath(pathname));
  return active?.mobileLabel ?? active?.label ?? 'Tổng quan';
}

export function openAdminDestination(destination: AdminDestination | 'overview', onUnavailable: (label: string) => void, apiMode = false) {
  const item = ADMIN_NAVIGATION.find((entry) => entry.id === destination);
  if (!item) return;
  if (!isAdminDestinationAvailable(destination, apiMode)) onUnavailable(item.label);
  else if (item.href) router.push(item.href);
  else onUnavailable(item.label);
}

function AdminText({ children, style, weight = 'regular', ...props }: TextProps & { weight?: keyof typeof ADMIN_FONT }) {
  return <Text {...props} style={[{ color: ADMIN_COLORS.heading, fontFamily: ADMIN_FONT[weight] }, style]}>{children}</Text>;
}

const ADMIN_MENU_GROUPS = [
  { label: undefined, ids: ['overview'] },
  { label: 'Tài khoản và chỗ ở', ids: ['users', 'ownerVerification', 'hotelModeration', 'hotels'] },
  { label: 'Vận hành', ids: ['bookings', 'payments', 'reviews', 'promotions'] },
  { label: 'Giám sát', ids: ['analytics', 'fraud', 'audit'] },
] as const;

export function AdminSidebar({
  compact,
  onUnavailable,
  onLogout,
  apiMode = false,
  mobile = false,
  email,
  onNavigate,
  onClose,
}: {
  compact: boolean;
  onUnavailable: (label: string) => void;
  onLogout?: () => void;
  apiMode?: boolean;
  mobile?: boolean;
  email?: string;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const fraudSummary = useFraudSummary();
  const activeSection = adminSectionFromPath(usePathname());
  const fraudCount = fraudSummary.data?.badgeCount ?? 0;
  return (
    <View style={[styles.sidebar, compact && styles.sidebarCompact, mobile && styles.sidebarMobile]}>
      <View style={[styles.brand, compact && styles.brandCompact]}>
        <View>
          <AdminText weight={compact ? 'bold' : 'display'} style={styles.brandTitle}>{compact ? 'BT' : 'Booking Travel'}</AdminText>
          {!compact ? <AdminText style={styles.brandSubtitle}>Quản trị hệ thống</AdminText> : null}
        </View>
        {onClose ? (
          <ControlPressable inverseFocus accessibilityRole="button" accessibilityLabel="Đóng menu Admin" onPress={onClose} style={styles.closeNav}>
            <AdminText style={styles.logoutLabel}>Đóng</AdminText>
          </ControlPressable>
        ) : null}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sidebarScroll} style={styles.sidebarList}>
        {ADMIN_MENU_GROUPS.map((group) => (
          <View key={group.ids[0]} style={styles.navGroup}>
            {!compact && group.label ? <AdminText weight="medium" style={styles.navGroupLabel}>{group.label}</AdminText> : null}
            {ADMIN_NAVIGATION.filter((item) => group.ids.some((id) => id === item.id)).map((item) => {
              const active = item.id === activeSection;
              const available = isAdminDestinationAvailable(item.id, apiMode);
              const label = mobile ? item.mobileLabel ?? item.label : item.label;
              return (
                <ControlPressable
                  inverseFocus
                  key={item.id}
                  accessibilityLabel={label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: !available }}
                  aria-current={active ? 'page' : undefined}
                  accessibilityHint={!available ? 'Chức năng chưa có dữ liệu thật' : undefined}
                  disabled={!available}
                  onPress={() => { onNavigate?.(); openAdminDestination(item.id, onUnavailable, apiMode); }}
                  style={({ pressed }) => [styles.navItem, active && styles.navActive, !available && styles.navUnavailable, pressed && styles.navPressed]}
                >
                  <SvgUri height={18} uri={Asset.fromModule(item.icon).uri} width={18} />
                  {!compact ? <AdminText weight={active ? 'semibold' : 'medium'} style={[styles.navLabel, !active && styles.navLabelInactive]}>{label}</AdminText> : null}
                  {item.id === 'fraud' && apiMode && fraudCount > 0 ? <AdminText weight="bold" style={styles.navBadge}>{fraudCount}</AdminText> : null}
                </ControlPressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      {onLogout ? (
        <View style={styles.sidebarFooter}>
          {email ? <AdminText numberOfLines={2} style={styles.sidebarEmail}>{email}</AdminText> : null}
          <ControlPressable inverseFocus accessibilityLabel="Đăng xuất Admin" accessibilityRole="button" onPress={onLogout} style={styles.logoutButton}>
            <AdminText weight="semibold" style={styles.logoutLabel}>Đăng xuất</AdminText>
          </ControlPressable>
        </View>
      ) : null}
    </View>
  );
}

export function DashboardKpiCard({ kpi, loading = false, onRetry }: { kpi: DashboardKpi; loading?: boolean; onRetry?: () => void }) {
  const compact = useWindowDimensions().width < breakpoint.compact + space.xxl;
  const supportingColor = kpi.tone === 'positive' ? ADMIN_COLORS.positive : kpi.tone === 'warning' ? ADMIN_COLORS.warning : ADMIN_COLORS.primary;
  return <View style={[styles.kpiCard, compact && styles.kpiCompact]}>
    <AdminText weight="medium" style={styles.kpiLabel}>{kpi.label}</AdminText>
    {loading ? <ActivityIndicator accessibilityLabel={`Đang tải ${kpi.label}`} color={ADMIN_COLORS.primary} style={styles.kpiLoading} /> : <AdminText weight="bold" style={styles.kpiValue}>{kpi.displayValue}</AdminText>}
    <AdminText weight="medium" style={[styles.kpiSupport, { color: supportingColor }]}>{kpi.supportingText}</AdminText>
    {onRetry ? <ControlPressable accessibilityRole="button" onPress={onRetry}><AdminText weight="semibold" style={styles.retryLink}>Thử lại</AdminText></ControlPressable> : null}
  </View>;
}

const revenueAmount = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const revenueAxis = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });

export function RevenueBarChart({ data, demo = false }: { data: DailyRevenue[]; demo?: boolean }) {
  const compact = useWindowDimensions().width < breakpoint.compact + space.xxl;
  const highest = Math.max(1, ...data.map((item) => item.amount));
  return <View style={styles.chart}>
    <View style={styles.chartPlot}>
      <View style={styles.chartAxis} accessible={false} accessibilityElementsHidden>
        {[highest, Math.round(highest / 2), 0].map((value, index) => (
          <AdminText key={index} style={styles.chartLabel}>{revenueAxis.format(value)}</AdminText>
        ))}
      </View>
      <View style={styles.chartSeries}>
        <View style={styles.chartGrid} pointerEvents="none">
          {[0, 1, 2].map((line) => <View key={line} style={styles.gridLine} />)}
        </View>
        <View style={styles.chartBars}>
          {data.map((item) => (
            <View key={item.day} accessible accessibilityRole="image" accessibilityLabel={`${item.day}, ${(demo ? String(item.amount) : revenueAmount.format(item.amount))}`} style={styles.barCell}>
              <View style={[styles.bar, { height: `${item.amount / highest * 100}%`, backgroundColor: item.highlighted ? chart.series[0] : chart.comparison }]} />
            </View>
          ))}
        </View>
      </View>
    </View>
    <View style={styles.chartLabels}>
      {data.map((item) => <AdminText key={item.day} weight="medium" style={[styles.chartLabel, styles.dayLabel]}>{compact ? item.day.split("/")[0] : item.day}</AdminText>)}
    </View>
    <View style={styles.chartLegend}><View style={styles.legendKey} /><AdminText style={styles.chartLabel}>{demo ? "Dữ liệu minh họa" : "Tiền đã thu · VND"}</AdminText></View>
  </View>;
}
function PendingTaskRow({ task, onUnavailable, apiMode }: { task: PendingTask; onUnavailable: (label: string) => void; apiMode: boolean }) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  const available = task.state === undefined && Boolean(task.destination);
  return <ControlPressable accessibilityRole="button" accessibilityState={{ disabled: !available && !task.onRetry }} disabled={!available && !task.onRetry} onPress={() => { if (task.onRetry && task.state === 'error') task.onRetry(); else if (task.destination && available) openAdminDestination(task.destination, onUnavailable, apiMode); }} style={({ pressed }) => [styles.pendingRow, mobile && styles.pendingRowMobile, pressed && { opacity: interaction.pressedOpacity }]}>
    <AdminText weight="bold" style={styles.pendingCount}>{task.count === null ? '—' : String(task.count)}</AdminText>
    <View style={styles.pendingCopy}><AdminText weight="medium" style={styles.pendingLabel} numberOfLines={mobile ? undefined : 2}>{task.label}</AdminText>{task.state ? <AdminText style={styles.pendingNote}>{task.state === 'loading' ? 'Đang tải...' : task.state === 'error' ? 'Không tải được · Thử lại' : 'Chưa khả dụng'}</AdminText> : null}</View>
  </ControlPressable>;
}

export function PendingTasksPanel({ tasks, onUnavailable, apiMode = false }: { tasks: PendingTask[]; onUnavailable: (label: string) => void; apiMode?: boolean }) {
  return <View style={styles.pendingCard}>
    <AdminText weight="semibold" style={styles.cardTitle}>Cần xử lý</AdminText>
    {tasks.length ? tasks.map((task) => <PendingTaskRow key={task.id} task={task} onUnavailable={onUnavailable} apiMode={apiMode} />) : <AdminText style={styles.empty}>Không có mục nào cần xử lý</AdminText>}
  </View>;
}

function RecentActivityRow({ activity, onUnavailable }: { activity: RecentActivity; onUnavailable: (label: string) => void }) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <ControlPressable accessibilityRole="button" accessibilityHint={activity.status} accessibilityState={{ disabled: !activity.destination }} disabled={!activity.destination} onPress={() => { if (activity.destination) openAdminDestination(activity.destination, onUnavailable); }} style={({ pressed }) => [styles.activityRow, mobile && styles.activityRowMobile, pressed && { opacity: 0.65 }]}>
    <AdminText style={[styles.activityTime, mobile && styles.activityTimeMobile]}>{activity.time}</AdminText>
    <AdminText weight="medium" style={[styles.activityDescription, mobile && styles.activityDescriptionMobile]} numberOfLines={mobile ? undefined : 2}>{activity.description}</AdminText>
    <AdminText weight="semibold" style={[styles.activityStatus, activity.tone === 'warning' && { color: ADMIN_COLORS.warning }, mobile && styles.activityStatusMobile]}>{activity.status}</AdminText>
  </ControlPressable>;
}

export function RecentActivityPanel({ activities, onUnavailable, loading = false, error = false, onRetry, logAvailable = true }: { activities: RecentActivity[]; onUnavailable: (label: string) => void; loading?: boolean; error?: boolean; onRetry?: () => void; logAvailable?: boolean }) {
  return <View style={styles.recentCard}>
    <View style={styles.recentHeader}>
      <AdminText weight="semibold" style={styles.cardTitle}>Hoạt động gần đây</AdminText>
      {logAvailable ? <ControlPressable accessibilityRole="button" onPress={() => openAdminDestination('audit', onUnavailable)}><AdminText weight="semibold" style={styles.recentLink}>Xem nhật ký</AdminText></ControlPressable> : <AdminText style={styles.pendingNote}>Nhật ký chưa khả dụng</AdminText>}
    </View>
    {loading ? <ActivityIndicator accessibilityLabel="Đang tải hoạt động gần đây" color={ADMIN_COLORS.primary} /> : error ? <View><AdminText style={styles.empty}>Không tải được hoạt động gần đây.</AdminText>{onRetry ? <ControlPressable accessibilityRole="button" onPress={onRetry}><AdminText weight="semibold" style={styles.retryLink}>Thử lại</AdminText></ControlPressable> : null}</View> : activities.length ? activities.map((activity) => <RecentActivityRow key={activity.id} activity={activity} onUnavailable={onUnavailable} />) : <AdminText style={styles.empty}>Chưa có hoạt động gần đây</AdminText>}
  </View>;
}

export function DashboardSkeleton({ stacked = false }: { stacked?: boolean }) {
  return <View style={styles.skeletonSections}>
    <View style={styles.kpiGrid}>{[0, 1, 2, 3].map((key) => <View key={key} style={[styles.kpiCard, stacked && styles.skeletonKpiStacked, styles.skeletonSurface]} />)}</View>
    <View style={[styles.middleRow, stacked && styles.skeletonMiddleStacked]}><View style={[styles.chartCard, stacked && styles.skeletonFullWidth, styles.skeletonSurface]} /><View style={[styles.pendingCard, stacked ? styles.skeletonFullWidth : { flex: 282 }, styles.skeletonSurface]} /></View>
    <View style={[styles.recentCard, styles.skeletonSurface]} />
  </View>;
}

export { AdminText };

const styles = StyleSheet.create({
  sidebar: { width: 252, backgroundColor: color.primary },
  sidebarCompact: { width: 64 },
  sidebarMobile: { flex: 1, width: '100%' },
  sidebarList: { flex: 1 },
  sidebarScroll: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.md },
  brand: { paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: color.secondary },
  brandCompact: { justifyContent: 'center' },
  brandTitle: { ...typography.heading, color: color.primaryForeground },
  brandSubtitle: { ...typography.caption, color: color.primarySoft },
  closeNav: { minHeight: touchTarget.standard, justifyContent: 'center', paddingHorizontal: space.sm },
  navGroup: { gap: space.xs },
  navGroupLabel: { ...typography.caption, color: color.primarySoft, paddingLeft: space.md },
  navItem: { minHeight: touchTarget.compact, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.md, borderLeftWidth: 2, borderLeftColor: 'transparent' },
  navActive: { backgroundColor: color.secondary, borderLeftColor: color.accent },
  navUnavailable: { opacity: 0.55 },
  navPressed: { opacity: interaction.pressedOpacity },
  navLabel: { ...typography.label, color: color.primaryForeground, flex: 1, minWidth: 0 },
  navLabelInactive: { color: color.primarySoft },
  navBadge: { ...typography.caption, backgroundColor: color.accent, color: color.accentForeground, paddingHorizontal: space.xs, borderRadius: radius.sm },
  sidebarFooter: { borderTopWidth: 1, borderTopColor: color.secondary, paddingHorizontal: space.lg, paddingTop: space.sm },
  sidebarEmail: { ...typography.caption, color: color.primarySoft },
  logoutButton: { minHeight: touchTarget.standard, justifyContent: 'center' },
  logoutLabel: { ...typography.label, color: color.primaryForeground },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  kpiCard: { flexGrow: 1, minWidth: 0, minHeight: 116, padding: space.lg, gap: space.xs, backgroundColor: color.surface, borderColor: color.border, borderWidth: 1, borderRadius: radius.lg },
  kpiCompact: { minHeight: 88, padding: space.md },
  kpiLabel: { ...typography.caption, color: color.muted },
  kpiValue: { ...typography.title, fontVariant: ['tabular-nums'] },
  kpiSupport: typography.caption,
  kpiLoading: { alignSelf: 'flex-start', height: 32 },
  retryLink: { color: color.primary, ...typography.caption, paddingVertical: space.sm },
  middleRow: { flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' },
  chartCard: { flex: 3, minWidth: 0, minHeight: 248, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.lg, gap: space.md },
  cardTitle: typography.body,
  chart: { gap: space.sm },
  chartPlot: { flexDirection: 'row', height: 132, gap: space.sm },
  chartAxis: { width: 44, justifyContent: 'space-between', alignItems: 'flex-end' },
  chartSeries: { flex: 1, minWidth: 0 },
  chartGrid: { ...StyleSheet.absoluteFill, justifyContent: 'space-between' },
  gridLine: { height: 1, backgroundColor: chart.grid },
  chartBars: { flex: 1, flexDirection: 'row' },
  barCell: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '54%', maxWidth: 32, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm },
  chartLabels: { flexDirection: 'row', marginLeft: 52 },
  chartLabel: { ...typography.caption, color: chart.label, fontVariant: ['tabular-nums'] },
  dayLabel: { flex: 1, textAlign: 'center' },
  chartLegend: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  legendKey: { width: 8, height: 8, borderRadius: radius.sm, backgroundColor: chart.comparison },
  pendingCard: { width: '100%', minWidth: 0, minHeight: 195, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.lg, gap: space.md },
  pendingRow: { minHeight: touchTarget.standard, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingRowMobile: { height: undefined, minHeight: 48 },
  pendingCount: { fontSize: 17, lineHeight: 24, color: ADMIN_COLORS.primary },
  pendingLabel: { flex: 1, fontSize: 12, lineHeight: 17 },
  pendingCopy: { flex: 1, gap: 2 },
  pendingNote: { ...typography.caption, color: color.muted },
  recentCard: { minHeight: 166, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.lg, gap: space.sm },
  recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recentLink: { fontSize: 12, lineHeight: 17, color: ADMIN_COLORS.primary },
  activityRow: { minHeight: touchTarget.standard, flexDirection: 'row', alignItems: 'center', paddingVertical: space.sm, gap: space.md, borderTopWidth: 1, borderTopColor: color.border },
  activityRowMobile: { flexDirection: 'column', alignItems: 'flex-start', minHeight: 48, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: ADMIN_COLORS.border },
  activityTime: { width: 65, color: ADMIN_COLORS.secondaryText, fontSize: 12, lineHeight: 17 },
  activityTimeMobile: { width: '100%' },
  activityDescription: { flex: 1, textAlign: 'left', ...typography.caption },
  activityDescriptionMobile: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', textAlign: 'left', width: '100%' },
  activityStatus: { width: 92, textAlign: 'right', fontSize: 11, lineHeight: 15, color: ADMIN_COLORS.primary },
  activityStatusMobile: { width: '100%', textAlign: 'left' },
  empty: { fontSize: 12, lineHeight: 18, color: ADMIN_COLORS.secondaryText, paddingVertical: 10 },
  skeletonSections: { gap: 18 },
  skeletonKpiStacked: { flexBasis: '47%' },
  skeletonMiddleStacked: { flexDirection: 'column' },
  skeletonFullWidth: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' },
  skeletonSurface: { backgroundColor: color.surfaceSubtle, borderColor: color.surfaceSubtle },
});

export const dashboardStyles = styles;
