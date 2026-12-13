import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View, TextInput } from 'react-native';
import { ControlPressable, controlStyles } from '@/components/control';
import { color, radius, space, touchTarget, typography } from '@/theme';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isAxiosError } from 'axios';
import { ReviewSummaryCard } from '@/features/ai-review-summary/ReviewSummaryCard';
import { apiClient } from '@/services/api-client';

import { InfoCard, OwnerButton, OwnerDataRow, OwnerScaffold, SectionTitle } from '../components';
import { ownerProfile } from '../mocks';
import { ownerScreenHref } from '../navigation';
import { ownerColors } from '../styles/tokens';
import { useTravelerStore } from '../../traveler/store';

export function OwnerReviewsScreen({ initialHotelId }: { initialHotelId?: string }) {
  const session = useTravelerStore((state) => state.session);
  const ownerId = session?.mode === 'api' && session.role === 'HOTEL_OWNER' ? session.userId : undefined;
  const queryClient = useQueryClient();
  const [hotelId, setHotelId] = useState<string | undefined>(initialHotelId);
  const [filter, setFilter] = useState<'all' | 'unanswered'>('all');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  type Review = { id: string; rating: number; title: string | null; content: string; createdAt: string; isVisible: boolean; author: { fullName: string }; hotel: { name: string }; reply: { content: string; version: number; isVisible: boolean; createdAt: string } | null };
  const hotels = useQuery({ queryKey: ['owner-review-hotels', ownerId], queryFn: async () => (await apiClient.get<{ id: string; name: string }[]>('/owner/hotels')).data, enabled: !!ownerId });
  const reviews = useQuery({ queryKey: ['owner-reviews', ownerId, hotelId, page], queryFn: async () => (await apiClient.get<Review[]>('/reviews/owner', { params: { hotelId, page } })).data, enabled: !!ownerId });
  const rows = reviews.data?.filter((item) => filter === 'all' || !item.reply) ?? [];
  const summaryHotelId = hotelId ?? (hotels.data?.length === 1 ? hotels.data[0].id : undefined);
  const save = async (item: Review) => {
    if (busy) return;
    setBusy(item.id); setError('');
    try {
      const content = (drafts[item.id] ?? item.reply?.content ?? '').trim();
      if (!content || content.length > 2000) { setError('Phản hồi phải có từ 1 đến 2000 ký tự.'); return; }
      if (item.reply) await apiClient.patch(`/reviews/${item.id}/reply`, { content, version: item.reply.version });
      else await apiClient.post(`/reviews/${item.id}/reply`, { content });
      setDrafts((state) => { const next = { ...state }; delete next[item.id]; return next; });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['owner-reviews', ownerId] }), queryClient.invalidateQueries({ queryKey: ['public-hotel-reviews'] })]);
    } catch (cause) {
      const status = isAxiosError(cause) ? cause.response?.status : undefined;
      setError(status === 409 ? 'Đánh giá hoặc phản hồi đã thay đổi. Tải lại rồi thử tiếp.' : status === 403 || status === 404 ? 'Bạn không còn quyền phản hồi đánh giá này.' : 'Không lưu được phản hồi. Bản nháp vẫn được giữ.');
    } finally { setBusy(null); }
  };
  return (
    <OwnerScaffold title="Đánh giá và phản hồi" onRefresh={() => void reviews.refetch()} refreshing={reviews.isRefetching}>
      {!ownerId ? <InfoCard><Text style={styles.muted}>Đăng nhập bằng tài khoản Chủ khách sạn để xem đánh giá.</Text></InfoCard> : null}
      {hotels.data && hotels.data.length > 1 ? <View style={styles.reviewFilters}><ControlPressable accessibilityRole="button" aria-pressed={!hotelId} style={[styles.reviewFilter, !hotelId && styles.selected]} onPress={() => { setHotelId(undefined); setPage(1); }}><Text style={styles.filterText}>Tất cả chỗ ở</Text></ControlPressable>{hotels.data.map((hotel) => <ControlPressable key={hotel.id} accessibilityRole="button" aria-pressed={hotelId === hotel.id} style={[styles.reviewFilter, hotelId === hotel.id && styles.selected]} onPress={() => { setHotelId(hotel.id); setPage(1); }}><Text style={styles.filterText}>{hotel.name}</Text></ControlPressable>)}</View> : null}
      {ownerId && summaryHotelId ? <ReviewSummaryCard key={summaryHotelId} hotelId={summaryHotelId} /> : null}
      <View style={styles.reviewFilters}>
        {(['all', 'unanswered'] as const).map((value) => <ControlPressable key={value} accessibilityRole="button" aria-pressed={filter === value}
          style={[styles.reviewFilter, filter === value && styles.selected]} onPress={() => setFilter(value)}>
          <Text style={styles.filterText}>{value === 'all' ? 'Tất cả' : 'Chưa phản hồi'}</Text>
        </ControlPressable>)}
      </View>
      {reviews.isPending && ownerId ? <Text style={styles.muted}>Đang tải đánh giá...</Text> : null}
      {reviews.isError ? <OwnerButton label="Thử lại" onPress={() => void reviews.refetch()} /> : null}
      {!reviews.isPending && !reviews.isError && rows.length === 0 ? <InfoCard><Text style={styles.muted}>Chưa có đánh giá phù hợp.</Text></InfoCard> : null}
      {rows.map((item) => <InfoCard key={item.id} style={styles.outlined}>
        <SectionTitle>{item.title || item.hotel.name}</SectionTitle>
        <Text style={styles.muted}>{item.hotel.name} · {item.author.fullName} · {new Date(item.createdAt).toLocaleDateString('vi-VN')}</Text>
        <OwnerDataRow label="Điểm đánh giá" value={`${item.rating}/10`} />
        <Text style={styles.rowText}>{item.content}</Text>
        {!item.isVisible ? <Text style={{ color: ownerColors.warning }}>Đánh giá đã bị ẩn</Text> : item.reply && !item.reply.isVisible ? <Text style={{ color: ownerColors.warning }}>Phản hồi đã bị ẩn bởi quản trị viên</Text> : <>
          <Text style={styles.rowText}>Phản hồi từ khách sạn</Text>
          <TextInput accessibilityLabel="Nội dung phản hồi" multiline maxLength={2000} placeholder="Nhập phản hồi cho khách" value={drafts[item.id] ?? item.reply?.content ?? ''} onChangeText={(value) => setDrafts((state) => ({ ...state, [item.id]: value }))} style={styles.reviewInput} />
          <OwnerButton label={busy === item.id ? 'Đang gửi...' : item.reply ? 'Chỉnh sửa phản hồi' : 'Gửi phản hồi'} disabled={!!busy} onPress={() => void save(item)} />
        </>}
      </InfoCard>)}
      {error ? <Text accessibilityRole="alert" style={{ color: ownerColors.danger }}>{error}</Text> : null}
      {page > 1 ? <OwnerButton label="Trang trước" secondary onPress={() => setPage(page - 1)} /> : null}
      {reviews.data?.length === 20 ? <OwnerButton label="Trang sau" secondary onPress={() => setPage(page + 1)} /> : null}
    </OwnerScaffold>
  );
}

export function OwnerReviewInsightsScreen({ hotelId }: { hotelId?: string }) {
  return <OwnerScaffold title="Phân tích đánh giá từ AI"><InfoCard>
    <SectionTitle>Tóm tắt theo khách sạn</SectionTitle>
    <Text style={styles.muted}>Chọn khách sạn trong mục Đánh giá và phản hồi để xem tóm tắt đánh giá hiện có.</Text>
    <OwnerButton label="Đánh giá và phản hồi" onPress={() => router.push(ownerScreenHref('reviews', hotelId))} />
  </InfoCard></OwnerScaffold>;
}

export function OwnerProfileScreen() {
  const session = useTravelerStore((state) => state.session);
  const profile = useTravelerStore((state) => state.profile);
  const logout = useTravelerStore((state) => state.logout);
  const handleLogout = () => {
    logout();
    router.replace('/auth/login');
  };

  return (
    <OwnerScaffold title="Tài khoản chủ khách sạn">
      <InfoCard>
        <SectionTitle>{session?.mode === 'api' ? profile.name : ownerProfile.name}</SectionTitle>
        <Text style={styles.muted}>{session?.mode === 'api' ? profile.email : `Chủ sở hữu ${ownerProfile.hotel}`}</Text>
        <OwnerDataRow label="Vai trò" value="Chủ khách sạn" />
        {session?.mode === 'api' ? <OwnerButton secondary label="Xem trạng thái xác minh" onPress={() => router.push('/owner-application/status')} /> : <OwnerDataRow label="Hồ sơ minh họa" value="Đã duyệt" />}
      </InfoCard>
      <InfoCard>
        <SectionTitle>Thông báo</SectionTitle>
        <OwnerButton label="Thông báo" onPress={() => router.push('/hotel-owner/notifications')} secondary />
        <OwnerButton label="Cài đặt thông báo" onPress={() => router.push('/hotel-owner/notification-preferences')} secondary />
      </InfoCard>
      <InfoCard>
        <SectionTitle>Phiên làm việc</SectionTitle>
        <OwnerButton label="Chuyển về tài khoản du khách" onPress={() => router.replace('/user/profile')} secondary />
        <OwnerButton label={session?.mode === 'api' ? 'Chuyển vai trò' : 'Xem luồng xác minh'} onPress={() => router.push((session?.mode === 'api' ? '/owner-application/role-switcher' : ownerScreenHref('role-switcher')) as Href)} secondary />
        <OwnerButton danger label="Đăng xuất" onPress={handleLogout} />
      </InfoCard>
    </OwnerScaffold>
  );
}

const styles = StyleSheet.create({
  outlined: { borderColor: color.border },
  reviewFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  reviewFilter: { paddingHorizontal: space.md, minHeight: touchTarget.standard, justifyContent: 'center', backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.borderControl },
  selected: { backgroundColor: color.primarySoft, borderColor: color.primary },
  filterText: { color: color.primary, ...typography.label, fontFamily: typography.family.semibold },
  reviewInput: { ...controlStyles.input, minHeight: 96, textAlignVertical: 'top' },
  muted: { color: color.muted, ...typography.label },
  rowText: { color: color.foreground, ...typography.label },
});
