import { useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ControlPressable } from '@/components/control';
import { useOwnerCurrent } from '@/features/owner-application/api';
import { useNotifications, useReadNotification } from '@/features/notifications/api';
import { useTravelerStore } from '@/features/traveler/store';
import { InfoCard, OwnerButton } from '../components';
import { useOwnerDesktop } from '../navigation/OwnerWorkspace';
import { ownerRoomHref, ownerScreenHref } from '../navigation/routes';
import { ownerHotelListKey } from '../hotels/api';
import { analyticsPeriod } from '../dashboard/analytics';
import {
  DashboardDatePicker,
  HotelPicker,
} from '../dashboard/DashboardFilters';
import {
  DashboardMetrics,
  DashboardNoHotel,
  DashboardSections,
  DashboardSkeleton,
} from '../dashboard/DashboardPanels';
import {
  calendarDate,
  dashboardKey,
  DASHBOARD_TIME_ZONE,
  addRoomAction,
  formatDashboardDate,
  HOTEL_STATUS_LABEL,
  OWNER_DASHBOARD_KEY,
  type DashboardFilter,
} from '../dashboard/model';
import {
  responseStatus,
  useDashboardHotels,
  useOwnerDashboard,
} from '../dashboard/queries';
import { clearOwnerDashboardCache } from '../dashboard/model';
import { dashboardStyles as s } from '../dashboard/styles';

export function OwnerDashboardScreen() {
  const desktop = useOwnerDesktop();
  const session = useTravelerStore((state) => state.session);
  if (session?.mode !== 'api')
    return (
      <SafeAreaView style={s.safe}>
        <View style={[s.content, desktop && s.desktopContent]}>
          <Text style={s.heading}>Đăng nhập để xem tổng quan</Text>
          <Text style={s.body}>
            Dashboard sử dụng dữ liệu khách sạn của tài khoản đã xác minh.
          </Text>
          <OwnerButton
            label="Đăng nhập"
            onPress={() => router.replace('/auth/login')}
          />
        </View>
      </SafeAreaView>
    );
  return (
    <DashboardContent
      key={`${session.userId}:${session.sessionId}:${session.role}`}
      userId={session.userId}
      sessionId={session.sessionId}
      owner={session.role === 'HOTEL_OWNER'}
    />
  );
}

function DashboardContent({
  userId,
  sessionId,
  owner,
}: {
  userId: string;
  sessionId: string;
  owner: boolean;
}) {
  const desktop = useOwnerDesktop();
  const client = useQueryClient();
  const verification = useOwnerCurrent(owner ? userId : undefined);
  const [filter, setFilter] = useState<DashboardFilter>(() => {
    const today = calendarDate(new Date());
    return { dateFrom: today, dateTo: today, timeZone: DASHBOARD_TIME_ZONE };
  });
  const [sheet, setSheet] = useState<'hotels' | 'dates' | null>(null);
  const [notice, setNotice] = useState('');
  const enabled = owner && Boolean(verification.data?.ownerEntitlementActive);
  const notifications = useNotifications(enabled ? userId : undefined);
  const readNotification = useReadNotification(userId);
  const reviewNotices = notifications.data?.filter((item) => item.type === 'HOTEL_REVIEW_CREATED' && !item.readAt).slice(0, 3);
  const query = useOwnerDashboard(userId, sessionId, filter, enabled);
  const hotels = useDashboardHotels(
    userId,
    sessionId,
    enabled && sheet === 'hotels',
  );
  const firstFocus = useRef(true);
  const refetch = query.refetch;
  const refresh = useCallback(() => {
    if (!enabled) return;
    void Promise.all([
      refetch(),
      client.invalidateQueries({ queryKey: ['notifications', userId] }),
      client.invalidateQueries({ queryKey: ownerHotelListKey(userId) }),
      client.invalidateQueries({ queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'HOTEL_OWNER', 'hotels'] }),
      client.invalidateQueries({ queryKey: [OWNER_DASHBOARD_KEY, userId, sessionId, 'HOTEL_OWNER', 'analytics'] }),
    ]);
  }, [client, enabled, refetch, sessionId, userId]);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else refresh();
    }, [refresh]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
  const statuses = [responseStatus(query.error), responseStatus(hotels.error)];
  const status =
    statuses.find((value) => value === 401 || value === 403) ??
    responseStatus(query.error);
  useEffect(() => {
    if (status === 401 || status === 403) clearOwnerDashboardCache(client);
  }, [status, client]);
  if (!owner || status === 401 || status === 403)
    return (
      <Redirect
        href={
          (status === 401 ? '/auth/login' : '/owner-application/status') as Href
        }
      />
    );
  const data =
    status === 401 || status === 403 || status === 404 ? undefined : query.data;
  const unavailable =
    query.isError || query.fetchStatus === 'paused' || verification.isError;
  const hotelName =
    data?.scope.hotel?.name ??
    (filter.hotelId ? 'Khách sạn đã chọn' : 'Tất cả khách sạn');
  const retry = refresh;
  const selectedHotel = data?.scope.hotel;
  const roomAction = addRoomAction(selectedHotel ?? null);
  const openRevenue = () => {
    const isToday = data && data.scope.dateFrom === data.scope.today && data.scope.dateTo === data.scope.today;
    const period = isToday ? analyticsPeriod('MONTH') : { ...filter, granularity: 'DAY' };
    router.push({ pathname: '/hotel-owner/screen/[id]', params: {
      id: 'revenue', ...(data?.scope.hotel?.id ? { hotelId: data.scope.hotel.id } : {}),
      dateFrom: period.dateFrom, dateTo: period.dateTo, granularity: period.granularity,
    } });
  };
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[s.safe, data?.scope.hotelCount === 0 && s.emptySafe]}
    >
      <ScrollView
        testID="owner-dashboard-scroll"
        contentContainerStyle={[s.content, desktop && s.desktopContent]}
        refreshControl={
          <RefreshControl
            refreshing={query.isFetching && Boolean(data)}
            onRefresh={retry}
          />
        }
      >
        {notice ? (
          <View style={s.notice}>
            <Text style={s.body}>{notice}</Text>
          </View>
        ) : null}
        {enabled ? reviewNotices?.map((item) => (
          <View key={item.id} style={s.notice}>
            <Text style={s.body}>{item.body}</Text>
            <OwnerButton secondary label="Đánh dấu đã đọc" disabled={readNotification.isPending} onPress={() => readNotification.mutate(item.id)} />
          </View>
        )) : null}
        {status === 404 ? (
          <View style={s.notice}>
            <Text style={s.body}>
              Khách sạn đã chọn không còn trong phạm vi quản lý.
            </Text>
            <OwnerButton
              label="Xem tất cả khách sạn"
              onPress={() => {
                client.removeQueries({
                  queryKey: dashboardKey(userId, sessionId, filter),
                  exact: true,
                });
                setFilter((old) => ({ ...old, hotelId: undefined }));
                setNotice('Đã chuyển về tất cả khách sạn.');
              }}
            />
          </View>
        ) : null}
        {unavailable && status !== 404 ? (
          <View style={s.notice}>
            <Text accessibilityRole="alert" style={s.body}>
              {data
                ? 'Đang xem dữ liệu đã lưu. Chưa thể cập nhật; hãy kiểm tra kết nối mạng.'
                : 'Không thể tải tổng quan. Vui lòng kiểm tra kết nối và thử lại.'}
            </Text>
            <OwnerButton secondary label="Thử lại" onPress={retry} />
          </View>
        ) : null}
        {data?.scope.hotelCount !== 0 ? (
          <View style={s.hero}>
            <Text accessibilityRole="header" style={s.title}>Tổng quan vận hành</Text>
            <View style={s.scope}>
              <ControlPressable accessibilityRole="button"
                onPress={() => setSheet('hotels')} style={s.selector}>
                <Text style={s.caption}>Phạm vi</Text>
                <Text style={s.eyebrow}>{hotelName} <Text aria-hidden>⌄</Text></Text>
                {data?.scope.hotel ? <Text style={s.caption}>{HOTEL_STATUS_LABEL[data.scope.hotel.status]}</Text> : null}
              </ControlPressable>
              <ControlPressable accessibilityRole="button"
                onPress={() => setSheet('dates')} style={s.dateTrigger}>
                <Text style={s.caption}>Kỳ thống kê · giờ Việt Nam</Text>
                <Text style={s.eyebrow}>{formatDashboardDate(filter.dateFrom)}{filter.dateFrom !== filter.dateTo ? ` – ${formatDashboardDate(filter.dateTo)}` : ''} <Text aria-hidden>⌄</Text></Text>
              </ControlPressable>
            </View>
          </View>
        ) : null}
        {!data && !unavailable ? <DashboardSkeleton /> : null}
        {data && data.scope.hotelCount === 0 ? (
          <DashboardNoHotel onCreateHotel={() => router.push(ownerScreenHref('hotel-basic'))} />
        ) : data ? (
          <>
            <DashboardMetrics data={data} onRevenue={openRevenue} />
            <Text style={s.caption}>
              So sánh: {formatDashboardDate(data.scope.previousFrom)} –{' '}
              {formatDashboardDate(data.scope.previousTo)}. Bộ lọc đếm đặt phòng
              tạo mới trong kỳ.
            </Text>
            <DashboardSections
              data={data}
              onManageHotels={() => router.push('/hotel-owner/hotels')}
              onAddRoom={() => router.push(roomAction.target === 'room' ? ownerRoomHref(roomAction.hotelId, undefined, 'rooms') : '/hotel-owner/hotels')}
              onPricing={() => router.push({ pathname: '/hotel-owner/pricing', params: data.scope.hotel?.id ? { hotelId: data.scope.hotel.id } : {} } as never)}
              onRevenue={openRevenue}
              addRoomDisabledReason={roomAction.target === 'blocked' ? roomAction.reason : undefined}
              addRoomHelp={roomAction.target === 'blocked' ? roomAction.reason : roomAction.help}
            />
            <InfoCard>
              <Text accessibilityRole="header" style={s.heading}>Vận hành và cài đặt</Text>
              <View style={s.shortcuts}>
                {[
                  { label: 'Quản lý booking', open: () => router.push({ pathname: '/hotel-owner/bookings', params: data.scope.hotel?.id ? { hotelId: data.scope.hotel.id } : {} } as never) },
                  { label: 'Khách lưu trú', open: () => router.push(ownerScreenHref('guests', data.scope.hotel?.id)) },
                  { label: 'Dự báo công suất và doanh thu', open: () => router.push(ownerScreenHref('forecast', data.scope.hotel?.id)) },
                  { label: 'Quản lý ưu đãi', open: () => router.push(ownerScreenHref('promotions', data.scope.hotel?.id)) },
                  { label: 'Đánh giá và phản hồi', open: () => router.push(ownerScreenHref('reviews', data.scope.hotel?.id)) },
                  { label: 'Thiết lập hỗ trợ AI cho khách sạn', open: () => router.push(ownerScreenHref('ai-support', data.scope.hotel?.id)) },
                  { label: 'Cài đặt thông báo', open: () => router.push('/hotel-owner/notification-preferences' as Href) },
                ].map(({ label, open }) => <View key={label} style={s.shortcut}><OwnerButton secondary label={label} onPress={open} /></View>)}
              </View>
            </InfoCard>
          </>
        ) : null}
        {data ? (
          <OwnerButton
            secondary
            label={query.isFetching ? 'Đang cập nhật…' : 'Làm mới tổng quan'}
            disabled={query.isFetching}
            onPress={retry}
          />
        ) : null}
      </ScrollView>
      {sheet === 'hotels' ? (
        <HotelPicker
          items={
            hotels.isError
              ? []
              : (hotels.data?.pages.flatMap((p) => p.items) ?? [])
          }
          selected={filter.hotelId}
          loading={hotels.isFetching}
          error={hotels.isError}
          more={hotels.hasNextPage}
          choose={(hotelId) => {
            setFilter((old) => ({ ...old, hotelId }));
            setSheet(null);
            setNotice('');
          }}
          retry={() => {
            void hotels.refetch();
          }}
          loadMore={() => {
            void hotels.fetchNextPage();
          }}
          close={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'dates' ? (
        <DashboardDatePicker
          value={filter}
          apply={(dateFrom, dateTo) => {
            setFilter((old) => ({ ...old, dateFrom, dateTo }));
            setSheet(null);
          }}
          close={() => setSheet(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}
