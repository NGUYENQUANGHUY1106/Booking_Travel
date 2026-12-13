import { ControlPressable } from "@/components/control";
import { breakpoint, color, interaction, radius, space, touchTarget, typography } from "@/theme";
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from '@/components/feedback';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { absoluteMediaUrl } from '@/services/media-url';
import { useTravelerStore } from '@/features/traveler/store';
import { AdminText } from '../dashboard/components';
import { AdminButton, AdminCard, AdminInput, AdminPage, AdminRow } from '../shared/ui';
import { ADMIN_COLORS } from '../theme';
import { ACCOMMODATION_LABELS, type AccommodationType } from './api';
import { useHotelReviewQueue } from './queries';

const TYPES = Object.keys(ACCOMMODATION_LABELS) as AccommodationType[];
const dateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function TypeChip({ type, selected, onPress }: { type: AccommodationType; selected: boolean; onPress: () => void }) {
  return <ControlPressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
    <AdminText weight="semibold" style={[styles.chipText, selected && styles.chipTextSelected]}>{ACCOMMODATION_LABELS[type]}</AdminText>
  </ControlPressable>;
}

export function HotelModerationScreen() {
  const tableLayout = useWindowDimensions().width >= breakpoint.desktop + 96;
  const session = useTravelerStore((state) => state.session);
  const { decision, search: initialSearch, types: initialTypes, sort: initialSort, page: initialPage } = useLocalSearchParams<{ decision?: string; search?: string; types?: string; sort?: string; page?: string }>();
  const [searchInput, setSearchInput] = useState(initialSearch ?? '');
  const [search, setSearch] = useState(initialSearch ?? '');
  const [types, setTypes] = useState<AccommodationType[]>(() => initialTypes?.split(',').filter((type): type is AccommodationType => type in ACCOMMODATION_LABELS) ?? []);
  const [sort, setSort] = useState<'newest' | 'oldest'>(initialSort === 'oldest' ? 'oldest' : 'newest');
  const [page, setPage] = useState(Math.max(1, Number(initialPage) || 1));
  useEffect(() => {
    const timer = setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch !== search) { setSearch(nextSearch); setPage(1); }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, search]);
  const queue = useHotelReviewQueue({ search, types, sort, page, limit: 10 });
  const totalPages = Math.max(1, Math.ceil((queue.data?.total ?? 0) / 10));
  const toggle = (type: AccommodationType) => {
    setTypes((current) => current.includes(type) ? current.filter((item) => item !== type) : [...current, type]);
    setPage(1);
  };
  const openDetail = (id: string) => router.push({ pathname: '/admin/detail/[kind]', params: { kind: 'hotel-moderation', id, search, types: types.join(','), sort, page: String(page) } } as unknown as Href);

  return <AdminPage title="Chỗ ở chờ duyệt" eyebrow="CHỖ Ở / HÀNG CHỜ DUYỆT" subtitle="Kiểm tra hồ sơ và đưa ra quyết định có ghi lý do." trailing={<AdminText style={styles.count}>{queue.data ? `${queue.data.total} hồ sơ` : 'Đang tải...'}</AdminText>}>
    {session?.mode !== 'api' ? <AdminCard><AdminText>Đăng nhập bằng tài khoản Admin để xem hàng chờ thật.</AdminText></AdminCard> : <>
      {decision === 'APPROVE' || decision === 'REJECT' ? <AdminCard tone={decision === "APPROVE" ? "success" : "yellow"}><AdminText accessibilityLiveRegion="polite">{decision === 'APPROVE' ? 'Đã duyệt chỗ ở.' : 'Đã từ chối hồ sơ và gửi lý do cho Chủ khách sạn.'}</AdminText></AdminCard> : null}
      <AdminCard title="Tìm kiếm và lọc hồ sơ">
        <View style={styles.searchRow}><AdminInput value={searchInput} onChangeText={setSearchInput} placeholder="Tìm tên chỗ ở, chủ sở hữu, email hoặc mã hồ sơ" /><AdminButton label="Làm mới" variant="outline" onPress={() => void queue.refetch()} /></View>
        <AdminText weight="semibold" style={styles.label}>Loại chỗ ở · chọn nhiều loại</AdminText>
        <View style={styles.chips}>{TYPES.map((type) => <TypeChip key={type} type={type} selected={types.includes(type)} onPress={() => toggle(type)} />)}</View>
        <View style={styles.chips}>
          <ControlPressable accessibilityRole="button" onPress={() => { setTypes([]); setPage(1); }} style={[styles.chip, !types.length && styles.chipSelected]}><AdminText weight="semibold" style={!types.length ? styles.chipTextSelected : undefined}>Tất cả</AdminText></ControlPressable>
          <ControlPressable accessibilityRole="button" onPress={() => { setSort((current) => current === 'newest' ? 'oldest' : 'newest'); setPage(1); }} style={styles.chip}><AdminText weight="semibold">{sort === 'newest' ? 'Mới gửi nhất ↓' : 'Cũ nhất ↑'}</AdminText></ControlPressable>
          {queue.isFetching && !queue.isPending ? <ActivityIndicator color={ADMIN_COLORS.primary} /> : null}
        </View>
      </AdminCard>
      {queue.isPending ? <ActivityIndicator color={ADMIN_COLORS.primary} /> : queue.isError ? <AdminCard><AdminText style={styles.error}>{isAxiosError(queue.error) && queue.error.response?.status === 403 ? 'Bạn không có quyền xem hồ sơ khách sạn.' : 'Không tải được hàng chờ. Kiểm tra kết nối rồi thử lại.'}</AdminText><AdminButton label="Thử lại" onPress={() => void queue.refetch()} /></AdminCard> : queue.data?.items.length === 0 ? <AdminCard><AdminText weight="semibold">{search || types.length ? 'Không có hồ sơ phù hợp với bộ lọc.' : 'Không có khách sạn chờ duyệt.'}</AdminText><AdminButton label="Làm mới" variant="outline" onPress={() => void queue.refetch()} /></AdminCard> : <>
        {tableLayout ? <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHeader]}><AdminText style={styles.hotelCell}>Cơ sở lưu trú</AdminText><AdminText style={styles.typeCell}>Loại chỗ ở</AdminText><AdminText style={styles.ownerCell}>Chủ sở hữu</AdminText><AdminText style={styles.dateCell}>Gửi lúc</AdminText><AdminText style={styles.statusCell}>Trạng thái</AdminText></View>
            {queue.data?.items.map((item) => <ControlPressable key={item.id} accessibilityRole="button" accessibilityLabel={`Xem hồ sơ ${item.name}, phiên bản ${item.version}`} onPress={() => openDetail(item.id)} style={({ pressed }) => [styles.tableRow, styles.dataRow, pressed && styles.pressed]}>
              <View style={styles.hotelCell}><View style={styles.hotelInline}>{item.coverImageUrl ? <Image source={{ uri: absoluteMediaUrl(item.coverImageUrl) }} style={styles.thumb} /> : <View style={styles.thumbEmpty}><AdminText style={styles.thumbText}>Ảnh</AdminText></View>}<View style={styles.hotelText}><AdminText weight="semibold" numberOfLines={2}>{item.name}</AdminText><AdminText style={styles.subtle} numberOfLines={2}>{item.address || 'Chưa có địa chỉ'} · {item.roomTypeCount} hạng phòng</AdminText></View></View></View>
              <View style={styles.typeCell}><AdminText weight="semibold" style={styles.typeBadge}>{ACCOMMODATION_LABELS[item.accommodationType] ?? item.accommodationType}</AdminText></View>
              <AdminText style={styles.ownerCell} numberOfLines={2}>{item.owner.fullName}</AdminText>
              <AdminText style={[styles.dateCell, styles.subtle]}>{dateTime(item.submittedAt)}</AdminText>
              <AdminText weight="semibold" style={[styles.statusCell, styles.pending]}>Chờ duyệt</AdminText>
            </ControlPressable>)}
        </View> : <AdminCard title="Danh sách hồ sơ">
          {queue.data?.items.map((item) => (
            <AdminRow
              key={item.id}
              title={item.name}
              leading={item.coverImageUrl ? <Image source={{ uri: absoluteMediaUrl(item.coverImageUrl) }} style={styles.thumb} /> : undefined}
              subtitle={[
                item.address || "Chưa có địa chỉ",
                item.roomTypeCount + " hạng phòng",
                ACCOMMODATION_LABELS[item.accommodationType] ?? item.accommodationType,
                item.owner.fullName,
                dateTime(item.submittedAt),
              ].join(" · ")}
              status="Chờ duyệt"
              tone="warning"
              onPress={() => openDetail(item.id)}
            />
          ))}
        </AdminCard>}
        <View style={styles.pagination}><AdminText style={styles.subtle}>Trang {page}/{totalPages} · {queue.data?.total ?? 0} hồ sơ</AdminText><View style={styles.actions}><AdminButton label="‹ Trước" variant="outline" disabled={page <= 1} onPress={() => setPage(page - 1)} /><AdminButton label="Sau ›" variant="outline" disabled={page >= totalPages} onPress={() => setPage(page + 1)} /></View></View>
      </>}
    </>}
  </AdminPage>;
}

const styles = StyleSheet.create({
  count: { ...typography.caption, color: color.muted, fontVariant: ["tabular-nums"] },
  searchRow: { flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: space.md },
  label: { ...typography.caption, color: color.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, alignItems: "center" },
  chip: { minHeight: touchTarget.standard, paddingHorizontal: space.md, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.md, justifyContent: "center", backgroundColor: color.surface },
  chipSelected: { borderColor: color.primary, backgroundColor: interaction.selected.background },
  chipText: typography.caption,
  chipTextSelected: { color: color.primary },
  table: { width: "100%", borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, backgroundColor: color.surface },
  tableRow: { flexDirection: "row", minHeight: 68, alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.md },
  tableHeader: { minHeight: touchTarget.standard, backgroundColor: color.surfaceSubtle, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  dataRow: { borderTopWidth: 1, borderTopColor: color.border },
  pressed: { backgroundColor: interaction.hover },
  hotelCell: { flex: 3, minWidth: 0, ...typography.caption },
  typeCell: { flex: 1.6, minWidth: 0, ...typography.caption },
  ownerCell: { flex: 1.8, minWidth: 0, ...typography.caption },
  dateCell: { flex: 1.4, minWidth: 0, ...typography.caption, fontVariant: ["tabular-nums"] },
  statusCell: { flex: 1, minWidth: 0, ...typography.caption, textAlign: "right" },
  hotelInline: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hotelText: { flex: 1, minWidth: 0, gap: space.xs },
  thumb: { width: 48, height: 48, borderRadius: radius.md },
  thumbEmpty: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: color.surfaceSubtle, alignItems: "center", justifyContent: "center" },
  thumbText: { ...typography.caption, color: color.muted },
  subtle: { ...typography.caption, color: color.muted },
  pending: { color: color.warning },
  typeBadge: { ...typography.caption, color: color.foreground },
  pagination: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: space.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  error: { ...typography.caption, color: color.danger },
});
