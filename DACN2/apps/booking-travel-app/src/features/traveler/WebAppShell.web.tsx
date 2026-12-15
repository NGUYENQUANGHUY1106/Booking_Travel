import { Link, usePathname, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ControlPressable } from '@/components/control';
import { NavigationMenu } from '@/components/layout-navigation';
import { breakpoint, color, radius, space, touchTarget, typography } from '@/theme';
import { useTravelerLanguage } from './display-preferences';
import { useTravelerStore } from './store';
import { activeWebNavSection } from './web-nav-model';

const NAV_ITEMS = [
  { label: 'Trang chủ', href: '/user', section: 'home' },
  { label: 'Tìm kiếm', href: '/user/search', section: 'search' },
  { label: 'Đặt phòng', href: '/user/bookings', section: 'bookings' },
  { label: 'Tin nhắn', href: '/user/messages', section: 'messages' },
  { label: 'Tài khoản', href: '/user/profile', section: 'profile' },
] as const;

export function WebAppShell({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const t = useTravelerLanguage();
  const session = useTravelerStore((state) => state.session);
  const user = session?.role === 'USER';
  const desktop = width >= breakpoint.desktop;
  const items = NAV_ITEMS.filter((item) => user || item.section === 'home' || item.section === 'search');
  const active = activeWebNavSection(pathname);

  return <View style={styles.shell}>
    <View style={styles.header}>
      <View style={[styles.inner, !desktop && styles.compactInner]}>
        <Link href="/user" asChild>
          <ControlPressable accessibilityRole="link" accessibilityLabel={t('Trang chủ Booking Travel')} style={styles.brandLink}>
            <Text style={styles.brand}>{width < 390 ? 'Booking' : 'Booking Travel'}</Text>
          </ControlPressable>
        </Link>
        {desktop ? <View accessibilityLabel="Điều hướng khách hàng" style={styles.nav}>
          {items.map((item) => <Link key={item.section} href={item.href as Href} asChild>
            <ControlPressable accessibilityRole="link" accessibilityState={{ selected: active === item.section }} aria-current={active === item.section ? 'page' : undefined} style={StyleSheet.flatten([styles.navItem, active === item.section && styles.navActive])}>
              <Text style={[styles.navText, active === item.section && styles.navTextActive]}>{t(item.label)}</Text>
            </ControlPressable>
          </Link>)}
        </View> : <NavigationMenu label={t('Điều hướng')} items={items.map((item) => ({ label: t(item.label), href: item.href as Href }))} />}
        {user ? <>
          <Link href={{ pathname: '/user/screen/[id]', params: { id: 'notifications' } }} asChild>
            <ControlPressable accessibilityRole="link" accessibilityLabel={t('Thông báo')} style={styles.action}>
              <Text style={styles.actionText}>{desktop ? t('Thông báo') : '🔔'}</Text>
            </ControlPressable>
          </Link>
          {desktop ? <NavigationMenu label={t('Menu tài khoản')} items={[
            { label: t('Tài khoản'), href: '/user/profile' },
            { label: t('Cài đặt thông báo'), href: { pathname: '/user/screen/[id]', params: { id: 'notification-preferences' } } },
          ]} /> : null}
        </> : <Link href="/auth/login" asChild><ControlPressable accessibilityRole="link" style={styles.action}><Text style={styles.actionText}>{t('Đăng nhập')}</Text></ControlPressable></Link>}
      </View>
    </View>
    <View style={styles.content}>{children}</View>
  </View>;
}

const styles = StyleSheet.create({
  shell: { flex: 1, minWidth: 0, backgroundColor: color.background },
  header: { backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border, zIndex: 10 },
  inner: { width: '100%', maxWidth: 1280, alignSelf: 'center', minHeight: 64, paddingHorizontal: space.xxl, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  compactInner: { minHeight: 56, paddingHorizontal: space.md },
  brandLink: { minHeight: touchTarget.standard, justifyContent: 'center', marginRight: space.md },
  brand: { ...typography.heading, fontFamily: typography.family.display, color: color.primary },
  nav: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, minWidth: 0 },
  navItem: { minHeight: touchTarget.standard, paddingHorizontal: space.sm, justifyContent: 'center', borderRadius: radius.md },
  navActive: { backgroundColor: color.primarySoft },
  navText: { ...typography.label, color: color.muted },
  navTextActive: { color: color.primary, fontFamily: typography.family.semibold },
  action: { minHeight: touchTarget.standard, paddingHorizontal: space.sm, justifyContent: 'center', borderRadius: radius.md },
  actionText: { ...typography.label, color: color.primary },
  content: { flex: 1, minHeight: 0 },
});
