import { useTravelerLanguage } from '@/features/traveler/display-preferences';
import { Tabs } from 'expo-router';

import { TravelerTabIcon } from '@/features/traveler/ui';
import { colors, font } from '@/features/traveler/theme';

export default function UserTabsLayout() {
  const t = useTravelerLanguage();
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 }, tabBarItemStyle: { minWidth: 0, maxWidth: 104, flex: 1 }, tabBarStyle: { width: '100%', maxWidth: 520, alignSelf: 'center', height: 74, paddingTop: 10, paddingBottom: 10, borderTopColor: '#F0F2F5', backgroundColor: colors.white } }}>
    <Tabs.Screen name="index" options={{ title: t('Trang chủ'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="home" /> }} />
    <Tabs.Screen name="search" options={{ title: t('Tìm kiếm'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="search" /> }} />
    <Tabs.Screen name="bookings" options={{ title: t('Đặt phòng'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="bookings" /> }} />
    <Tabs.Screen name="messages" options={{ title: t('Tin nhắn'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="messages" /> }} />
    <Tabs.Screen name="profile" options={{ title: t('Tài khoản'), tabBarIcon: ({ focused }) => <TravelerTabIcon focused={focused} name="profile" /> }} />
  </Tabs>;
}
