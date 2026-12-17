// Only registered screen names reach the terminal. Never log a URL, query values or arbitrary IDs.
type Entry = { route: string; view?: string; demo?: string };
const screens = new Map<string, Entry>();

function page(path: string, route: string, view?: string) {
  screens.set(path, { route, view });
}

// Several Expo routes dispatch dozens of screens from the same [id].tsx file.
function group(prefix: string, param: string, folder: string) {
  const route = prefix.slice(1) + '/[' + param + ']';
  return (ids: string, file: string, demo?: string) => {
    for (const id of ids.split(' ')) {
      const view = file.startsWith('/') ? file.slice(1) : folder + '/' + file;
      screens.set(prefix + '/' + id, { route, view, demo: demo && folder + '/' + demo });
    }
  };
}

page('/', 'index');
page('/address-demo', 'address-demo');
page('/design-system', 'design-system');
page('/auth/admin-demo', 'auth/admin-demo');
const auth = group('/auth', 'id', 'traveler');
auth('splash onboarding role-entry welcome login register otp forgot reset profile-setup preferences-setup location-permission', 'AuthScreens');

page('/user', 'user/(tabs)/index', 'traveler/HomeScreen');
page('/user/search', 'user/(tabs)/search', 'traveler/SearchScreens');
page('/user/bookings', 'user/(tabs)/bookings', 'traveler/BookingScreens');
page('/user/messages', 'user/(tabs)/messages', 'chat/ConversationListScreen');
page('/user/profile', 'user/(tabs)/profile', 'traveler/AccountScreens');
const user = group('/user/screen', 'id', 'traveler');
user('search-entry destination dates guests results filters sort map map-preview accommodation amenities no-results nearby', 'SearchScreens');
user('hotel-detail gallery hotel-amenities policies', 'hotel-detail/HotelDetailScreen');
user('rooms', 'rooms/RoomListScreen');
user('room-detail', 'rooms/RoomDetailScreen');
user('sold-out', 'HotelScreens');
user('report-hotel', '/reports/HotelReportScreen');
user('nearby-places', 'hotel-detail/NearbyPlacesScreen');
user('booking-review guest-info special-requests voucher price-breakdown payment-method payment-confirm booking-confirmation price-insight', 'LiveBookingFlow');
user('payment-processing payment-success payment-failed', 'LivePaymentScreens');
user('my-bookings bookings-empty booking-detail', 'LiveBookingFlow', 'BookingScreens');
user('qr-ticket', 'LiveBookingConfirmationScreen', 'BookingScreens');
user('invoice', 'BookingInvoiceScreen', 'BookingScreens');
user('cancel-booking refund-request', 'LiveRefundScreens', 'BookingScreens');
user('favorites wishlist', 'WishlistScreens');
user('compare', 'HotelComparisonScreen');
user('chat-list', '/chat/ConversationListScreen');
user('chat-detail', '/chat/ConversationScreen');
user('chat-attachments notifications review-submitted report-review', 'SocialScreens');
user('notification-preferences', '/notifications/NotificationPreferencesScreen');
user('write-review edit-review my-reviews', 'LiveReviewScreens', 'SocialScreens');
user('travel-chat', 'TravelChatScreen');
user('ai-home ai-search ai-compare ai-review-summary travel-planner travel-plan-result budget-planner smart-packing ai-history ai-unavailable', 'AiScreens');
user('profile edit-profile travel-preferences loyalty settings logout-confirm', 'AccountScreens');
user('language-currency', 'DisplayPreferencesScreen');
user('travel-history recent', 'TravelHistoryScreen');
user('price-alerts', 'RoomWatchesScreen');
user('popular-destinations home-loading home-offline home-no-location network-offline global-loading', 'TravelerScreenRouter');

page('/owner-application', 'owner-application/index', 'owner-application/screens');
page('/owner-application/form', 'owner-application/form', 'owner-application/screens');
page('/owner-application/status', 'owner-application/status', 'owner-application/status-screens');
page('/owner-application/role-switcher', 'owner-application/role-switcher', 'owner-application/status-screens');
page('/hotel-owner', 'hotel-owner/(tabs)/index', 'hotel-owner/screens/OwnerDashboardScreen');
page('/hotel-owner/bookings', 'hotel-owner/(tabs)/bookings', 'hotel-owner/screens/OwnerBookingScreens');
page('/hotel-owner/hotels', 'hotel-owner/(tabs)/hotels', 'hotel-owner/hotels/OwnerHotelProfileScreens');
page('/hotel-owner/messages', 'hotel-owner/(tabs)/messages', 'chat/ConversationListScreen');
page('/hotel-owner/pricing', 'hotel-owner/(tabs)/pricing', 'hotel-owner/screens/OwnerPricingScreen');
page('/hotel-owner/profile', 'hotel-owner/(tabs)/profile', 'hotel-owner/screens/OwnerInsightsScreens');
page('/hotel-owner/availability', 'hotel-owner/availability', 'hotel-owner/screens/OwnerInventoryScreen');
page('/hotel-owner/notifications', 'hotel-owner/notifications', 'traveler/SocialScreens');
page('/hotel-owner/notification-preferences', 'hotel-owner/notification-preferences', 'notifications/NotificationPreferencesScreen');
const owner = group('/hotel-owner/screen', 'id', 'hotel-owner/screens');
owner('become-owner verification-form verification-status role-switcher', 'OwnerOnboardingScreens');
owner('owner-empty', 'OwnerHotelScreens');
owner('hotel-detail hotel-draft hotel-pending hotel-approved hotel-rejected hotel-suspended hotel-basic', '/hotel-owner/hotels/OwnerHotelProfileScreens');
owner('hotel-location', '/hotel-owner/hotels/OwnerHotelLocationScreen');
owner('hotel-media', '/hotel-owner/hotels/OwnerHotelMediaScreen');
owner('hotel-amenities', '/hotel-owner/hotels/OwnerHotelAmenitiesScreen');
owner('hotel-review', '/hotel-owner/hotels/OwnerHotelReviewScreen');
owner('rooms', '/hotel-owner/hotels/OwnerHotelRoomsScreen');
owner('room-edit', '/hotel-owner/hotels/OwnerHotelRoomCreateScreen');
owner('availability availability-booked availability-blocked block-room', 'OwnerInventoryScreen');
owner('pricing', 'OwnerPricingScreen');
owner('pricing-ai pricing-ai-confirm', 'OwnerPricingAiScreen');
owner('promotions promotion-edit', 'OwnerPromotionsScreen');
owner('booking-detail', 'OwnerBookingScreens');
owner('guests guest-detail', 'OwnerGuestScreens');
owner('qr-checkin checkin checkout', 'OwnerStayScreens');
owner('chat-detail', '/chat/ConversationScreen');
owner('reviews review-insights', 'OwnerInsightsScreens');
owner('revenue analytics', 'OwnerAnalyticsScreens');
owner('forecast', 'OwnerForecastScreen');
owner('ai-support', 'OwnerAiSupportScreen');

page('/admin', 'admin/index', 'admin/dashboard/AdminDashboardScreen');
const admin = group('/admin', 'section', 'admin');
const detail = group('/admin/detail', 'kind', 'admin');
for (const register of [admin, detail]) {
  register('users', 'users/screens');
  register('owner-verification', 'owner-verification/screens');
  register('hotels', 'hotel-management/screens');
  register('bookings', 'bookings/screens');
  register('payments', 'payments/monitoring-screens');
  register('reports', 'reports/screens');
  register('fraud', 'fraud/screens');
}
admin('hotel-moderation', 'hotel-moderation/queue-screen');
admin('reviews', 'reports/screens');
admin('promotions voucher', 'promotions/screens');
admin('analytics', 'analytics/screen');
admin('audit', 'audit/screen');
detail('hotel-moderation', 'hotel-moderation/detail-screen');
detail('refunds', 'payments/monitoring-screens');

export function screenSource(pathname: string, live: boolean, hasBooking = false) {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  const entry = screens.get(path);
  if (!entry) return;
  const review = hasBooking && (path === '/user/screen/write-review' || path === '/user/screen/edit-review');
  const view = !live && !review && entry.demo ? entry.demo : entry.view;
  const root = 'apps/booking-travel-app/src/';
  const route = root + 'app/' + entry.route + '.tsx';
  const file = view ? root + 'features/' + view + '.tsx' : route;
  return '[Đang ở trang] ' + path + '\n  Giao diện → ' + file +
    (view ? '\n  Điều hướng → ' + route : '');
}
