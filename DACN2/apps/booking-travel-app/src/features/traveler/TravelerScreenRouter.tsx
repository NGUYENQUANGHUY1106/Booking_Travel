import { RoomWatchesScreen } from './RoomWatchesScreen';
import { TravelHistoryScreen } from './TravelHistoryScreen';
import { color, radius, space, typography } from '@/theme';
import { ActivityIndicator } from '@/components/feedback';
import { Image, StyleSheet, View } from 'react-native';

import { AccountScreen, type AccountScreenId } from './AccountScreens';
import { AiScreen, type AiScreenId } from './AiScreens';
import { BookingScreen, type BookingScreenId } from './BookingScreens';
import { DESTINATIONS } from './data';
import { HotelScreen, type HotelScreenId } from './HotelScreens';
import { PublicHotelCard } from './PublicHotelCard';
import { usePublicHotelDiscovery } from './public-hotels';
import { SearchScreen, type SearchScreenId } from './SearchScreens';
import { SocialScreen, type SocialScreenId } from './SocialScreens';
import { useTravelerStore } from './store';
import { Card, EmptyState, T, TravelerScaffold, go } from './ui';

const SEARCH: SearchScreenId[] = ['search-entry', 'destination', 'dates', 'guests', 'results', 'filters', 'sort', 'map', 'map-preview', 'accommodation', 'amenities', 'no-results', 'nearby'];
const HOTEL: HotelScreenId[] = ['hotel-detail', 'gallery', 'hotel-amenities', 'policies', 'nearby-places', 'rooms', 'room-detail', 'sold-out', 'report-hotel'];
const BOOKING: BookingScreenId[] = ['booking-review', 'guest-info', 'special-requests', 'voucher', 'price-breakdown', 'payment-method', 'payment-confirm', 'payment-processing', 'payment-success', 'payment-failed', 'booking-confirmation', 'my-bookings', 'booking-detail', 'qr-ticket', 'cancel-booking', 'refund-request', 'invoice', 'bookings-empty'];
const SOCIAL: SocialScreenId[] = ['favorites', 'wishlist', 'compare', 'chat-list', 'chat-detail', 'chat-attachments', 'notifications', 'notification-preferences', 'write-review', 'review-submitted', 'edit-review', 'my-reviews', 'report-review'];
const AI: AiScreenId[] = ['travel-chat', 'ai-home', 'ai-search', 'ai-compare', 'ai-review-summary', 'travel-planner', 'travel-plan-result', 'budget-planner', 'smart-packing', 'price-insight', 'ai-history', 'ai-unavailable'];
const ACCOUNT: AccountScreenId[] = ['profile', 'edit-profile', 'travel-preferences', 'language-currency', 'loyalty', 'settings', 'logout-confirm'];

function DiscoveryScreen({ id }: { id: string }) {
  if (id === 'home-loading' || id === 'global-loading') return <TravelerScaffold editorial title="Đang tải"><Card><ActivityIndicator color={color.primary} /><T accessibilityLiveRegion="polite">Đang chuẩn bị chuyến đi cho bạn</T></Card></TravelerScaffold>;
  if (id === 'home-offline' || id === 'network-offline') return <TravelerScaffold editorial title="Ngoại tuyến"><EmptyState action="Thử lại" detail="Kiểm tra kết nối rồi thử lại." onPress={() => go('results')} title="Không có kết nối mạng" /></TravelerScaffold>;
  if (id === 'home-no-location') return <TravelerScaffold editorial title="Khách sạn gần bạn"><EmptyState action="Chọn điểm đến" detail="Bạn vẫn có thể tìm chỗ nghỉ bằng cách nhập địa điểm." onPress={() => go('destination')} title="Chưa có quyền vị trí" /></TravelerScaffold>;
  if (id === 'price-alerts') return <RoomWatchesScreen />;
  if (id === 'popular-destinations') return (
    <TravelerScaffold editorial title="Điểm đến nổi bật" back>
      {DESTINATIONS.map((destination) => (
        <Card key={destination.name} style={styles.destination} onPress={() => {
          useTravelerStore.getState().setSearch({ destination: destination.name });
          go('results');
        }}>
          <Image source={destination.image} resizeMode="cover" style={styles.photo} />
          <View style={styles.destinationCopy}>
            <T style={styles.destinationName}>{destination.name}</T>
            <T style={styles.destinationDetail}>{destination.detail}</T>
          </View>
        </Card>
      ))}
    </TravelerScaffold>
  );
  return <LiveHotelDiscovery />;
}

function LiveHotelDiscovery() {
  const hotels = usePublicHotelDiscovery();
  return <TravelerScaffold title="Chỗ ở đang mở bán" back>
    {hotels.isPending ? <Card><T>Đang tải khách sạn...</T></Card> : null}
    {hotels.isError ? <EmptyState title="Không tải được khách sạn" detail="Kiểm tra kết nối máy chủ rồi thử lại." action="Thử lại" onPress={() => void hotels.refetch()} /> : null}
    {!hotels.isPending && !hotels.isError && !hotels.data?.length ? <EmptyState title="Chưa có chỗ ở công khai" detail="Hãy thử lại sau khi có khách sạn mở bán." action="Tìm kiếm" onPress={() => go('results')} /> : null}
    {hotels.data?.slice(0, 6).map((hotel) => <PublicHotelCard hotel={hotel} key={hotel.id} />)}
  </TravelerScaffold>;
}

export function TravelerScreenRouter({ id, hotelId, roomId, conversationId, bookingId }: { id: string; hotelId?: string; roomId?: string; conversationId?: string; bookingId?: string }) {
  if (id === 'travel-history' || id === 'recent') return <TravelHistoryScreen />;
  if (SEARCH.includes(id as SearchScreenId)) return <SearchScreen hotelId={hotelId} id={id as SearchScreenId} roomId={roomId} />;
  if (HOTEL.includes(id as HotelScreenId)) return <HotelScreen bookingId={bookingId} hotelId={hotelId} id={id as HotelScreenId} roomId={roomId} />;
  if (BOOKING.includes(id as BookingScreenId)) return <BookingScreen id={id as BookingScreenId} />;
  if (SOCIAL.includes(id as SocialScreenId)) return <SocialScreen bookingId={bookingId} conversationId={conversationId} id={id as SocialScreenId} />;
  if (AI.includes(id as AiScreenId)) return <AiScreen id={id as AiScreenId} />;
  if (ACCOUNT.includes(id as AccountScreenId)) return <AccountScreen id={id as AccountScreenId} />;
  if (['popular-destinations', 'price-alerts', 'home-loading', 'home-offline', 'home-no-location', 'global-loading', 'network-offline'].includes(id)) return <DiscoveryScreen id={id} />;
  return <TravelerScaffold title="Không tìm thấy màn hình" back><EmptyState action="Về trang chủ" detail="Màn hình này không thuộc bản demo hiện tại." onPress={() => go('search-entry')} title="Đường dẫn không hợp lệ" /></TravelerScaffold>;
}

const styles = StyleSheet.create({
  destination: { padding: space.sm, gap: 0, borderWidth: 1, borderColor: color.border },
  photo: { width: '100%', aspectRatio: 2.4, maxHeight: 240, borderRadius: radius.md },
  destinationCopy: { padding: space.sm, gap: space.xs },
  destinationName: { ...typography.heading, fontFamily: typography.family.display },
  destinationDetail: { ...typography.label, color: color.muted },
});
