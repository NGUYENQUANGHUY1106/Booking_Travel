import { Tabs } from 'expo-router';
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { NavigationMenu } from '@/components/layout-navigation';
import { useTravelerLanguage } from '@/features/traveler/display-preferences';
import { T, TravelerTabIcon, go } from '@/features/traveler/ui';
import { breakpoint, color, radius, space, touchTarget, typography } from '@/theme';

function CustomerTabBar(props: BottomTabBarProps) {
  const t = useTravelerLanguage();
  return (
    <View style={styles.top}>
      <View style={styles.topInner}>
        <T style={styles.brand}>Booking Travel</T>
        <BottomTabBar {...props} />
        <ControlPressable accessibilityRole="button" accessibilityLabel={t('Thông báo')} onPress={() => go('notifications')} style={styles.icon}>
          <T style={styles.notificationLabel}>{t('Thông báo')}</T>
        </ControlPressable>
        <NavigationMenu label={t('Menu tài khoản')} items={[
          { label: t('Tài khoản'), href: '/user/profile' },
          { label: t('Cài đặt thông báo'), href: { pathname: '/user/screen/[id]', params: { id: 'notification-preferences' } } },
        ]} />
      </View>
    </View>
  );
}

export default function UserTabsLayout() {
  const t = useTravelerLanguage();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= breakpoint.desktop;
  return (
    <Tabs tabBar={desktop ? (props) => <CustomerTabBar {...props} /> : undefined} screenOptions={{
      headerShown: false,
      tabBarPosition: desktop ? 'top' : 'bottom',
      tabBarLabelPosition: desktop ? 'beside-icon' : 'below-icon',
      tabBarActiveTintColor: color.primary,
      tabBarInactiveTintColor: color.muted,
      tabBarActiveBackgroundColor: color.primarySoft,
      tabBarLabelStyle: [styles.label, desktop ? styles.desktopLabel : width < breakpoint.compact && styles.narrowLabel],
      tabBarItemStyle: desktop ? styles.desktopItem : styles.mobileItem,
      tabBarStyle: desktop ? styles.desktopBar : styles.mobileBar,
    }}>
      <Tabs.Screen name="index" options={{ title: t('Trang chủ'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="home" /> }} />
      <Tabs.Screen name="search" options={{ title: t('Tìm kiếm'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="search" /> }} />
      <Tabs.Screen name="bookings" options={{ title: t('Đặt phòng'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="bookings" /> }} />
      <Tabs.Screen name="messages" options={{ title: t('Tin nhắn'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="messages" /> }} />
      <Tabs.Screen name="profile" options={{ title: t('Tài khoản'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="profile" /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  mobileBar: { borderTopColor: color.border, backgroundColor: color.surface },
  mobileItem: { minWidth: 0, flex: 1, borderRadius: radius.md },
  label: { fontFamily: typography.family.medium, fontSize: 11 },
  narrowLabel: { fontSize: 10 },
  top: { backgroundColor: color.surface, borderBottomColor: color.border, borderBottomWidth: 1 },
  topInner: { width: '100%', maxWidth: 1240, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xxl },
  brand: { ...typography.heading, fontFamily: typography.family.display, color: color.primary, marginRight: space.lg },
  icon: { minHeight: touchTarget.standard, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  notificationLabel: { ...typography.caption, fontFamily: typography.family.semibold, color: color.primary },
  desktopBar: { flex: 1, height: 64, paddingVertical: space.sm, backgroundColor: color.surface, borderBottomWidth: 0 },
  desktopItem: { minWidth: 0, borderRadius: radius.md },
  desktopLabel: typography.label,
});
