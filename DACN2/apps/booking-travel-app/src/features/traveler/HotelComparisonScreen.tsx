import { color, radius, space } from "@/theme";
import { ActivityIndicator } from '@/components/feedback';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { useShallow } from 'zustand/react/shallow';

import { dateLabel } from './data';
import { publicMediaUrl, useHotelComparison, type ComparisonHotel } from './public-hotels';
import { HotelComparisonInsight } from './HotelComparisonInsight';
import { confirmedSearchStay } from './stay-context';
import { useTravelerStore } from './store';
import { colors } from './theme';
import { Button, Card, EmptyState, T, TravelerScaffold, go } from './ui';

function priceLabel(hotel: ComparisonHotel, hasStay: boolean) {
  if (hotel.price === null || !hotel.currency) return hasStay ? '—' : 'Chưa có giá';
  const amount = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: hotel.currency,
    maximumFractionDigits: 0,
  }).format(Number(hotel.price));
  return `Từ ${amount}${hasStay ? '' : ' / đêm'}`;
}

export function HotelComparisonScreen() {
  const ids = useTravelerStore((state) => state.compare);
  const remove = useTravelerStore((state) => state.removeComparedHotels);
  const { checkIn, checkOut, adults, children, rooms, staySelection, selectHotel } =
    useTravelerStore(useShallow((state) => ({
      checkIn: state.checkIn,
      checkOut: state.checkOut,
      adults: state.adults,
      children: state.children,
      rooms: state.rooms,
      staySelection: state.staySelection,
      selectHotel: state.selectHotel,
    })));
  const hasStay = confirmedSearchStay(staySelection, checkIn, checkOut);
  const stay = hasStay ? { checkIn, checkOut, adults, children, rooms } : undefined;
  const query = useHotelComparison(ids, stay);
  const hotels = query.data?.hotels ?? [];
  const unavailable = query.data?.unavailableIds ?? [];

  const rows: { label: string; value: (hotel: ComparisonHotel) => string }[] = [
    { label: hasStay ? 'Tổng giá lưu trú' : 'Giá tham khảo', value: (hotel) => priceLabel(hotel, hasStay) },
    {
      label: 'Phòng trống',
      value: (hotel) => hotel.available === null ? 'Chọn ngày để kiểm tra'
        : hotel.available ? 'Còn phòng phù hợp' : 'Không còn phòng phù hợp',
    },
    { label: 'Hạng sao', value: (hotel) => hotel.starRating ? `${hotel.starRating} sao` : 'Chưa xếp hạng' },
    {
      label: 'Điểm khách chấm',
      value: (hotel) => hotel.reviewScore === null ? 'Chưa có đánh giá'
        : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(hotel.reviewScore)}/10 · ${hotel.reviewCount} đánh giá`,
    },
    { label: 'Vị trí', value: (hotel) => hotel.address || 'Chưa cập nhật' },
    { label: 'Tiện nghi', value: (hotel) => hotel.amenities.map((item) => item.name).join(' · ') || 'Chưa cập nhật' },
    { label: 'Chính sách hủy', value: (hotel) => hotel.cancellationPolicy || (hotel.freeCancellation ? 'Hủy miễn phí' : 'Chưa công bố') },
  ];

  return (
    <TravelerScaffold editorial wide title="So sánh khách sạn" back>
      <Card>
        <T weight="semibold">Đã chọn {ids.length}/4 khách sạn</T>
        <T style={styles.muted}>
          {hasStay
            ? `${dateLabel(checkIn)} – ${dateLabel(checkOut)} · ${adults} người lớn · ${children} trẻ em · ${rooms} phòng`
            : 'Giá từ mỗi đêm. Chọn cùng ngày lưu trú, số khách và số phòng để so sánh tổng giá và phòng trống.'}
        </T>
        <Button label={hasStay ? 'Đổi điều kiện lưu trú' : 'Chọn điều kiện lưu trú'} onPress={() => go('search-entry')} secondary compact />
      </Card>
      {ids.length >= 2 && query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {query.isError ? (
        <EmptyState title="Không tải được bảng so sánh" detail="Vui lòng kiểm tra kết nối và thử lại." action="Thử lại" onPress={() => void query.refetch()} />
      ) : null}
      {unavailable.length ? (
        <Card>
          <T>Có {unavailable.length} khách sạn không còn khả dụng công khai và đã được loại khỏi bảng.</T>
          <Button label="Bỏ khỏi danh sách đã chọn" onPress={() => remove(unavailable)} secondary compact />
        </Card>
      ) : null}
      {ids.length < 2 || (query.isSuccess && hotels.length < 2) ? (
        <EmptyState title="Cần ít nhất 2 khách sạn" detail="Chọn 2 đến 4 khách sạn từ Trang chủ hoặc Kết quả tìm kiếm." action="Chọn thêm khách sạn" onPress={() => go('search-entry')} />
      ) : null}
      {hotels.length ? (
        <>
          <T style={styles.muted}>Cuộn ngang để xem các cột khách sạn.</T>
          <ScrollView horizontal style={styles.table} nestedScrollEnabled>
            <View>
              <View style={styles.row}>
                <View style={styles.criterion}><T weight="bold">Khách sạn</T></View>
                {hotels.map((hotel) => (
                  <View key={hotel.id} style={[styles.cell, styles.hotel]}>
                    {hotel.coverImageUrl ? <Image source={{ uri: publicMediaUrl(hotel.coverImageUrl) }} style={styles.image} /> : null}
                    <T weight="bold">{hotel.name}</T>
                    <Button label="Xem chi tiết" onPress={() => {
                      selectHotel(hotel.id, hasStay);
                      go('hotel-detail', { hotelId: hotel.id });
                    }} secondary compact />
                    <Button label="Bỏ chọn" onPress={() => remove([hotel.id])} secondary compact />
                  </View>
                ))}
              </View>
              {rows.map(({ label, value }) => (
                <View key={label} style={styles.row}>
                  <View style={styles.criterion}><T weight="semibold">{label}</T></View>
                  {hotels.map((hotel) => (
                    <View key={hotel.id} style={styles.cell}><T>{value(hotel)}</T></View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        </>
      ) : null}
      {hotels.length >= 2 ? (
        <HotelComparisonInsight
          key={JSON.stringify([hotels.map((hotel) => hotel.id), stay])}
          hotelIds={hotels.map((hotel) => hotel.id)}
          stay={stay}
          refreshComparison={() => void query.refetch()}
        />
      ) : null}
    </TravelerScaffold>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  table: { flexGrow: 0, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: colors.white },
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.border },
  criterion: { width: 110, padding: space.md, backgroundColor: color.surfaceSubtle },
  cell: { width: 174, padding: space.md, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: color.border },
  hotel: { gap: 8 },
  image: { width: '100%', height: 80, borderRadius: 8, backgroundColor: color.surfaceSubtle },
});
