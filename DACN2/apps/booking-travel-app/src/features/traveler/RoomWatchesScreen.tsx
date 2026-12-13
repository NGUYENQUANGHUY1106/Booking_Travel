import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { apiClient } from '@/services/api-client';
import { useTravelerStore } from './store';
import { Button, Card, Chip, Field, T, TravelerScaffold, go } from './ui';

type Stay = {
  hotelId: string;
  roomId?: string;
  checkIn: string;
  checkOut: string;
  quantity: number;
  adults: number;
  children: number;
};
type RoomWatch = Stay & {
  id: string;
  kind: string;
  state: 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'CLOSED' | 'SENT';
  baseline: string | null;
  target: string | null;
  currency: string | null;
  hotelName?: string;
  roomName?: string;
};

const STATUS = { ACTIVE: 'Đang theo dõi', PAUSED: 'Tạm dừng', EXPIRED: 'Đã hết hạn', CLOSED: 'Đã đóng', SENT: 'Đã thông báo' };

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(' ');
    if (typeof message === 'string') return message;
  }
  return 'Không thể lưu lượt theo dõi. Vui lòng thử lại.';
}

function useRoomWatches() {
  const session = useTravelerStore((state) => state.session);
  const user = session?.mode === 'api' ? session.userId : undefined;
  const client = useQueryClient();
  const key = ['room-watches', user ?? ''];
  return {
    user,
    query: useQuery({
      queryKey: key,
      enabled: Boolean(user),
      queryFn: async () => (await apiClient.get<RoomWatch[]>('/room-watches')).data,
      refetchOnMount: 'always',
    }),
    refresh: () => client.invalidateQueries({ queryKey: key }),
  };
}

function priceLabel(amount: string, currency: string | null) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: currency ?? 'VND' }).format(Number(amount));
}

export function RoomWatchForm({ hotelId, roomId, validStay, priceAvailable }: {
  hotelId: string;
  roomId?: string;
  validStay: boolean;
  priceAvailable?: boolean;
}) {
  const { user, refresh, query } = useRoomWatches();
  const { checkIn, checkOut, rooms, adults, children } = useTravelerStore();
  const [expanded, setExpanded] = useState(false);
  const [percent, setPercent] = useState(false);
  const [threshold, setThreshold] = useState('');
  const matching = query.data?.find((watch) => watch.kind === 'PRICE' && watch.hotelId === hotelId
    && (watch.roomId ?? undefined) === roomId && watch.checkIn === checkIn && watch.checkOut === checkOut
    && watch.quantity === rooms && watch.adults === adults && watch.children === children);
  const create = useMutation({
    mutationFn: () => apiClient.post<RoomWatch>('/room-watches/price', {
      hotelId, roomId, checkIn, checkOut, quantity: rooms, adults, children,
      ...(percent ? { discountPercent: threshold.trim() } : { targetPrice: threshold.trim() }),
    }),
    onSuccess: () => { setExpanded(false); return refresh(); },
  });

  if (!validStay || !priceAvailable) return null;
  if (matching) return <Button label="Xem theo dõi giảm giá" onPress={() => go('price-alerts')} secondary />;

  return (
    <Card>
      <Button label="Theo dõi giảm giá" secondary onPress={() => {
        if (!user) router.push('/auth/login');
        else setExpanded((value) => !value);
      }} />
      {expanded ? <>
        <T>{checkIn} – {checkOut} · {rooms} phòng · {adults} người lớn · {children} trẻ em</T>
        <T>Ngưỡng áp dụng cho tổng giá phòng trong cả kỳ lưu trú.</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Giá mục tiêu" selected={!percent} onPress={() => { setPercent(false); setThreshold(''); }} />
          <Chip label="% giảm" selected={percent} onPress={() => { setPercent(true); setThreshold(''); }} />
        </View>
        <Field label={percent ? 'Phần trăm giảm (1–99)' : 'Giá mục tiêu (theo tiền tệ của phòng)'} keyboardType="decimal-pad" value={threshold} onChangeText={setThreshold} />
        <Button label="Lưu theo dõi" disabled={create.isPending || !threshold.trim()} onPress={() => create.mutate()} />
        {create.isError ? <T accessibilityRole="alert">{errorMessage(create.error)}</T> : null}
      </> : null}
    </Card>
  );
}

export function AvailabilityWatchButton({ hotelId, roomId }: { hotelId: string; roomId: string }) {
  const { user, query, refresh } = useRoomWatches();
  const { checkIn, checkOut, adults, children, rooms } = useTravelerStore();
  const watch = query.data?.find((item) => item.kind === 'AVAILABILITY'
    && item.roomId === roomId && item.checkIn === checkIn && item.checkOut === checkOut
    && item.quantity === rooms && item.adults === adults && item.children === children);
  const create = useMutation({
    mutationFn: () => apiClient.post('/room-watches/availability', {
      hotelId, roomId, checkIn, checkOut, quantity: rooms, adults, children,
    }),
    onSuccess: refresh,
  });

  return <Card>
    <Button label={watch ? 'Xem theo dõi phòng' : 'Báo tôi khi có phòng'} secondary disabled={create.isPending}
      onPress={() => {
        if (!user) router.push('/auth/login');
        else if (watch) go('price-alerts');
        else create.mutate();
      }} />
    {create.isError ? <T accessibilityRole="alert">{errorMessage(create.error)}</T> : null}
    {watch ? <T>{STATUS[watch.state]}</T> : null}
  </Card>;
}

export function RoomWatchesScreen() {
  const { user, query, refresh } = useRoomWatches();
  const { watchId } = useLocalSearchParams<{ watchId?: string }>();
  const mutation = useMutation({
    mutationFn: async ({ watch, remove }: { watch: RoomWatch; remove?: boolean }) => {
      const path = `/room-watches/${encodeURIComponent(watch.id)}`;
      if (remove) await apiClient.delete(path);
      else await apiClient.patch(path, { paused: watch.state === 'ACTIVE' });
    },
    onSuccess: refresh,
  });
  const watches = [...(query.data ?? [])].sort((a, b) => Number(b.id === watchId) - Number(a.id === watchId));
  function open(watch: RoomWatch) {
    const state = useTravelerStore.getState();
    state.selectHotel(watch.hotelId);
    state.setSearch({ rooms: watch.quantity, adults: watch.adults, children: watch.children });
    state.confirmStay(watch.checkIn, watch.checkOut, watch.hotelId);
    go(watch.roomId ? 'room-detail' : 'hotel-detail', {
      hotelId: watch.hotelId, ...(watch.roomId ? { roomId: watch.roomId } : {}),
    });
  }

  return <TravelerScaffold editorial title="Theo dõi giá và tình trạng phòng" back>
    {!user ? <Button label="Đăng nhập" onPress={() => router.push('/auth/login')} /> : null}
    {user && query.isPending ? <T>Đang tải lượt theo dõi…</T> : null}
    {query.isError ? <Button label="Tải lại" onPress={() => void query.refetch()} /> : null}
    {query.isSuccess && !watches.length ? <T>Bạn chưa theo dõi phòng nào.</T> : null}
    {mutation.isError ? <T accessibilityRole="alert">{errorMessage(mutation.error)}</T> : null}
    {watches.map((watch) => <Card key={watch.id}>
      <T weight="bold">{watch.hotelName ?? 'Khách sạn'}{watch.roomName ? ` · ${watch.roomName}` : ''}</T>
      <T>{watch.checkIn} – {watch.checkOut} · {watch.quantity} phòng</T>
      <T>{watch.kind === 'AVAILABILITY' ? 'Phòng có lại' : 'Giảm giá'} · {STATUS[watch.state]}{watch.target ? ` · Mục tiêu ${priceLabel(watch.target, watch.currency)}` : ''}</T>
      <Button label="Xem chỗ ở" secondary onPress={() => open(watch)} />
      {watch.state === 'ACTIVE' || watch.state === 'PAUSED' ? <Button label={watch.state === 'ACTIVE' ? 'Tạm dừng' : 'Tiếp tục'} secondary disabled={mutation.isPending} onPress={() => mutation.mutate({ watch })} /> : null}
      <Button label="Xóa theo dõi" secondary disabled={mutation.isPending} onPress={() => mutation.mutate({ watch, remove: true })} />
    </Card>)}
  </TravelerScaffold>;
}
