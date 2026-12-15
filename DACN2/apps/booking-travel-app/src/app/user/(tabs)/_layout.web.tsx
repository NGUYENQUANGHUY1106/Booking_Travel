import { Tabs } from 'expo-router';

export default function UserWebTabsLayout() {
  return <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="index" />
    <Tabs.Screen name="search" />
    <Tabs.Screen name="bookings" />
    <Tabs.Screen name="messages" />
    <Tabs.Screen name="profile" />
  </Tabs>;
}
