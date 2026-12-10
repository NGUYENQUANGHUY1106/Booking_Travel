export const OWNER_WORKSPACE_NAV = [
  { id: 'dashboard', screen: 'index', label: 'Tổng quan', href: '/hotel-owner' },
  { id: 'hotel', screen: 'hotels', label: 'Khách sạn', href: '/hotel-owner/hotels' },
  { id: 'booking', screen: 'bookings', label: 'Đặt phòng', href: '/hotel-owner/bookings' },
  { id: 'message', screen: 'messages', label: 'Tin nhắn', href: '/hotel-owner/messages' },
  { id: 'account', screen: 'profile', label: 'Tài khoản', href: '/hotel-owner/profile' },
] as const;

export function ownerWorkspaceArea(pathname: string) {
  const [, section, screen] = pathname.split('/').filter(Boolean);
  const id = section === 'screen' ? screen : section;
  if (!id) return 'dashboard';
  if (['messages', 'chat-detail', 'ai-support'].includes(id)) return 'message';
  if (['profile', 'notifications', 'notification-preferences', 'role-switcher'].includes(id) || id.startsWith('verification-')) return 'account';
  if (id.startsWith('book') || ['checkin', 'checkout', 'qr-checkin', 'guests', 'guest-detail'].includes(id)) return 'booking';
  if (['revenue', 'analytics', 'forecast', 'review-insights'].includes(id)) return 'dashboard';
  return 'hotel';
}
