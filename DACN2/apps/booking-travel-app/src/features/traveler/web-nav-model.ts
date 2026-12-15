export type WebNavSection = 'home' | 'search' | 'bookings' | 'messages' | 'profile';

const SEARCH_SCREENS = new Set(['search-entry', 'destination', 'dates', 'guests', 'results', 'filters', 'sort', 'map', 'map-preview', 'accommodation', 'amenities', 'no-results', 'nearby']);
const BOOKING_SCREENS = new Set(['booking-review', 'guest-info', 'special-requests', 'voucher', 'price-breakdown', 'payment-method', 'payment-confirm', 'payment-processing', 'payment-success', 'payment-failed', 'booking-confirmation', 'my-bookings', 'booking-detail', 'qr-ticket', 'cancel-booking', 'refund-request', 'invoice', 'bookings-empty']);
const MESSAGE_SCREENS = new Set(['chat-list', 'chat-detail', 'chat-attachments']);
const PROFILE_SCREENS = new Set(['profile', 'edit-profile', 'travel-preferences', 'language-currency', 'loyalty', 'settings', 'logout-confirm', 'notification-preferences']);

export function activeWebNavSection(pathname: string): WebNavSection {
  if (pathname.startsWith('/user/search')) return 'search';
  if (pathname.startsWith('/user/bookings')) return 'bookings';
  if (pathname.startsWith('/user/messages')) return 'messages';
  if (pathname.startsWith('/user/profile')) return 'profile';

  const screen = pathname.match(/^\/user\/screen\/([^/?]+)/)?.[1];
  if (screen && SEARCH_SCREENS.has(screen)) return 'search';
  if (screen && BOOKING_SCREENS.has(screen)) return 'bookings';
  if (screen && MESSAGE_SCREENS.has(screen)) return 'messages';
  if (screen && PROFILE_SCREENS.has(screen)) return 'profile';
  return 'home';
}
