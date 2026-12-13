import { ControlPressable } from "@/components/control";
import { color, interaction, radius, semantic, space, touchTarget, typography } from "@/theme";
import { useMemo, useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import { FlatList, Image, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { dateLabel, nights } from "../data";
import { publicMediaUrl, usePublicHotel } from "../public-hotels";
import { useTravelerStore } from "../store";
import { confirmedStayForHotel } from '../stay-context';
import { colors } from "../theme";
import { EmptyState, T, go, goBack } from "../ui";
import { usePublicRooms } from "./api";
import { applyRoomFilters, EMPTY_ROOM_FILTERS } from "./room-filter";
import { RoomCard } from "./RoomCard";
import { RoomFilter } from "./RoomFilter";
import type { PublicRoom, RoomFilters } from "./types";

export function RoomListScreen({ hotelId }: { hotelId?: string }) {
  const { checkIn, checkOut, staySelection, selectedHotelId, adults, children, rooms, selectedRoomId, selectHotel, selectRoom } = useTravelerStore();
  const validStay = confirmedStayForHotel(staySelection, checkIn, checkOut, selectedHotelId, hotelId ?? '');
  const hotel = usePublicHotel(hotelId ?? "");
  const roomsQuery = usePublicRooms(hotelId, validStay ? checkIn : '', validStay ? checkOut : '', rooms, adults, children);
  const insets = useSafeAreaInsets();
  const [filters, setFilters] = useState<RoomFilters>(EMPTY_ROOM_FILTERS);
  const [filterVisible, setFilterVisible] = useState(false);
  const [error, setError] = useState("");
  const filtered = useMemo(() => applyRoomFilters(roomsQuery.data ?? [], filters), [roomsQuery.data, filters]);
  const activeFilters = filters.classes.length + filters.views.length + filters.beds.length + filters.amenities.length;

  const select = (room: PublicRoom) => {
    if (!validStay) {
      selectHotel(room.hotelId);
      selectRoom(room.name, room.id);
      go('dates', { hotelId: room.hotelId, roomId: room.id });
      return;
    }
    if (!room.availability?.canBook) return;
    setError("");
    selectHotel(room.hotelId);
    selectRoom(room.name, room.id, Number(room.availability.rateSummary.minPricePerNight));
  };
  const chosen = filtered.find((room) => room.id === selectedRoomId && room.hotelId === hotelId);
  const continueBooking = async () => {
    if (!validStay) { go('dates', { hotelId: hotelId!, ...(chosen ? { roomId: chosen.id } : {}) }); return; }
    if (!chosen?.availability?.canBook) return;
    const fresh = await roomsQuery.refetch();
    if (fresh.isError || !fresh.data) {
      setError('Không kiểm tra lại được phòng trống. Kiểm tra kết nối và thử lại.');
      return;
    }
    const latest = fresh.data?.find((room) => room.id === chosen.id);
    if (!latest?.availability?.canBook) {
      setError('Phòng vừa hết hoặc không đủ cho kỳ này. Vui lòng chọn lại ngày, khách hoặc phòng.');
      return;
    }
    if (latest.availability.rateSummary.totalRoomAmount !== chosen.availability.rateSummary.totalRoomAmount) {
      selectRoom(latest.name, latest.id, Number(latest.availability.rateSummary.minPricePerNight));
      setError('Giá phòng vừa thay đổi. Hãy kiểm tra giá mới rồi bấm Tiếp tục lần nữa.');
      return;
    }
    setError('');
    selectRoom(latest.name, latest.id, Number(latest.availability.rateSummary.minPricePerNight));
    go('booking-review', { hotelId: chosen.hotelId, roomId: chosen.id });
  };

  if (!hotelId)
    return <SafeAreaView style={styles.center}><EmptyState title="Thiếu mã khách sạn" detail="Không thể tải danh sách phòng khi đường dẫn không có hotelId." action="Quay lại" onPress={goBack} /></SafeAreaView>;
  if (hotel.isPending || roomsQuery.isPending)
    return <SafeAreaView style={styles.center}><ActivityIndicator color={colors.primary} size="large" /><T style={styles.muted}>Đang tải các loại phòng...</T></SafeAreaView>;
  if (hotel.isError || roomsQuery.isError || !hotel.data)
    return <SafeAreaView style={styles.center}><EmptyState title="Không tải được phòng" detail="Khách sạn không tồn tại, chưa công khai hoặc kết nối máy chủ bị gián đoạn." action="Thử lại" onPress={() => { void hotel.refetch(); void roomsQuery.refetch(); }} /></SafeAreaView>;

  const cover = hotel.data.coverImageUrl ?? hotel.data.gallery?.[0]?.url;
  const address = [hotel.data.addressLine, hotel.data.city, hotel.data.province].filter(Boolean).join(", ");
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <View style={styles.header}>
        <ControlPressable accessibilityLabel="Quay lại" onPress={goBack} style={styles.back}><T weight="bold" style={styles.backText}>‹</T></ControlPressable>
        <View style={styles.headerTitle}><T accessibilityRole="header" style={styles.title} numberOfLines={1}>Chọn phòng</T><T numberOfLines={1} style={styles.headerHotel}>{hotel.data.name}</T></View>
        <ControlPressable onPress={() => setFilterVisible(true)} style={styles.filterButton}><T weight="semibold" style={styles.filterText}>Lọc{activeFilters ? ` (${activeFilters})` : ""}</T></ControlPressable>
      </View>
      <FlatList
        contentContainerStyle={styles.list}
        data={filtered}
        keyExtractor={(room) => room.id}
        ListHeaderComponent={<>
          <View style={styles.summary}>
            {cover ? <Image source={{ uri: publicMediaUrl(cover) }} style={styles.hotelImage} /> : <View style={[styles.hotelImage, styles.imageEmpty]} />}
            <View style={styles.summaryText}><T weight="bold" numberOfLines={2}>{hotel.data.name}</T><T numberOfLines={2} style={styles.muted}>{address || "Chưa cập nhật địa chỉ"}</T>{hotel.data.starRating ? <T style={styles.rating}>★ {hotel.data.starRating} sao</T> : null}</View>
          </View>
          <View style={styles.trip}><T weight="semibold">{validStay ? `${dateLabel(checkIn)} – ${dateLabel(checkOut)} · ${nights(checkIn, checkOut)} đêm` : 'Chọn ngày để xem giá và phòng trống'}</T><T style={styles.muted}>{adults} người lớn · {children} trẻ em · {rooms} phòng</T><ControlPressable accessibilityRole="button" style={styles.tripAction} onPress={() => go('dates', { hotelId })}><T style={styles.filterText}>{validStay ? 'Sửa ngày lưu trú' : 'Chọn ngày lưu trú'}</T></ControlPressable><ControlPressable accessibilityRole="button" style={styles.tripAction} onPress={() => go('guests', { hotelId })}><T style={styles.filterText}>Sửa số khách và phòng</T></ControlPressable></View>
          {validStay && roomsQuery.data?.length && !roomsQuery.data.some((room) => room.availability?.canBook) ? <View style={styles.soldOutNotice}><T>Không có phòng phù hợp cho kỳ này.</T><ControlPressable onPress={() => go('dates', { hotelId })}><T style={styles.filterText}>Đổi ngày lưu trú</T></ControlPressable></View> : null}
          {error ? <T accessibilityRole="alert" style={styles.error}>{error}</T> : null}
          <View style={styles.resultRow}><T weight="semibold">Chọn phòng phù hợp · {filtered.length} hạng phòng</T>{activeFilters ? <ControlPressable onPress={() => setFilters(EMPTY_ROOM_FILTERS)}><T style={styles.filterText}>Xóa lọc</T></ControlPressable> : null}</View>
        </>}
        ListEmptyComponent={<EmptyState title="Không có phòng phù hợp" detail={roomsQuery.data?.length ? "Hãy xóa bớt bộ lọc để xem các loại phòng khác." : "Khách sạn chưa có loại phòng đang mở bán."} action={roomsQuery.data?.length ? "Xóa bộ lọc" : "Quay lại"} onPress={() => roomsQuery.data?.length ? setFilters(EMPTY_ROOM_FILTERS) : goBack()} />}
        renderItem={({ item }) => <RoomCard room={item} hasStay={validStay} selected={selectedRoomId === item.id && item.availability?.canBook === true} onDetail={() => go("room-detail", { hotelId, roomId: item.id })} onSelect={() => select(item)} onDates={() => go("dates", { hotelId, roomId: item.id })} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        showsVerticalScrollIndicator={false}
      />
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}><ControlPressable accessibilityRole="button" disabled={validStay && (!chosen?.availability?.canBook || roomsQuery.isFetching)} onPress={() => void continueBooking()} style={[styles.continueButton, validStay && (!chosen?.availability?.canBook || roomsQuery.isFetching) && styles.disabled]}><T weight="semibold" style={styles.continueText}>{!validStay ? 'Chọn ngày lưu trú' : roomsQuery.isFetching ? 'Đang kiểm tra lại...' : 'Tiếp tục đặt phòng'}</T></ControlPressable></View>
      <RoomFilter filters={filters} onChange={setFilters} onClose={() => setFilterVisible(false)} rooms={roomsQuery.data ?? []} visible={filterVisible} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.background },
  center: { flex: 1, gap: 12, padding: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
  header: { width: "100%", maxWidth: 760, alignSelf: "center", minHeight: 64, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.white },
  back: { width: touchTarget.standard, height: touchTarget.standard, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: color.surfaceSubtle },
  backText: { color: colors.navy, fontSize: 28 },
  headerTitle: { flex: 1 },
  title: { ...typography.title, fontFamily: typography.family.display, color: color.primary },
  headerHotel: { color: colors.muted, fontSize: 11 },
  filterButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: 10 },
  filterText: { color: colors.primary, fontSize: 13 },
  list: { width: "100%", maxWidth: 760, alignSelf: "center", padding: space.lg, paddingBottom: space.xxxl },
  summary: { padding: 12, flexDirection: "row", gap: 12, borderRadius: 16, backgroundColor: colors.white },
  hotelImage: { width: 92, height: 78, borderRadius: 12 },
  imageEmpty: { backgroundColor: color.surfaceSubtle },
  summaryText: { flex: 1, gap: 4 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  rating: { color: color.accentText, fontSize: 12 },
  tripAction: { minHeight: touchTarget.compact, justifyContent: "center", alignSelf: "flex-start" },
  trip: { marginTop: space.md, padding: space.lg, gap: space.xs, borderRadius: radius.lg, borderLeftWidth: 2, borderLeftColor: color.accent, backgroundColor: color.surfaceSubtle },
  error: { marginTop: 10, padding: 12, color: colors.error, borderRadius: 12, backgroundColor: semantic.danger.surface },
  soldOutNotice: { marginTop: 10, padding: 12, gap: 6, borderRadius: 12, backgroundColor: semantic.danger.surface },
  resultRow: { paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  separator: { height: space.lg },
  footer: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: space.lg, paddingTop: 10, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  continueButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  continueText: { color: colors.white },
  disabled: { backgroundColor: interaction.disabled.foreground },
});
