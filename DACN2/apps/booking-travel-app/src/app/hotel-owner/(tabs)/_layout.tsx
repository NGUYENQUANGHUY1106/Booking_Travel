import { OWNER_WORKSPACE_NAV } from '@/features/hotel-owner/navigation/workspace-navigation';
import { useWindowDimensions } from 'react-native';
import { useOwnerDesktop } from '@/features/hotel-owner/navigation/OwnerWorkspace';
import { breakpoint, color, radius } from '@/theme';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OWNER_FONT } from '@/features/hotel-owner/styles/tokens';

import { OwnerTabIcon } from '@/features/hotel-owner';

const tabBarStyle = {
  width: '100%',
  alignSelf: 'center',
  borderTopColor: color.border,
  backgroundColor: color.surface,
} as const;

export default function HotelOwnerTabsLayout() {
  const insets = useSafeAreaInsets();
  const desktop = useOwnerDesktop();
  const { width } = useWindowDimensions();
  return (
    <Tabs
        tabBar={desktop ? () => null : undefined}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: color.primary,
          tabBarActiveBackgroundColor: color.primarySoft,
          tabBarInactiveTintColor: color.muted,
          tabBarLabelStyle: {
            fontSize: width < breakpoint.compact ? 10 : 11,
            lineHeight: 16,
            fontFamily: OWNER_FONT.medium,
          },
          tabBarItemStyle: { minWidth: 0, borderRadius: radius.md, flex: 1 },
          tabBarStyle: {
            ...tabBarStyle,
            height: 56 + insets.bottom,
            paddingBottom: insets.bottom,
          },
          tabBarHideOnKeyboard: true,
        }}
      >
        {OWNER_WORKSPACE_NAV.map((item) => (
          <Tabs.Screen
            key={item.screen}
            name={item.screen}
            options={{
              title: item.label,
              tabBarIcon: ({ focused }) => <OwnerTabIcon focused={focused} name={item.id} />,
            }}
          />
        ))}
        <Tabs.Screen name="pricing" options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />
    </Tabs>
  );
}
