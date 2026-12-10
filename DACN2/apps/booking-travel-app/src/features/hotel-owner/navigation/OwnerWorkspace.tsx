import { Link, usePathname } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { NavigationMenu } from '@/components/layout-navigation';
import { breakpoint, color, interaction, radius, space, touchTarget, typography } from '@/theme';
import { OwnerTabIcon } from '../components/owner-ui';
import { OWNER_WORKSPACE_NAV, ownerWorkspaceArea } from './workspace-navigation';

export function useOwnerDesktop() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= breakpoint.desktop;
}

export function OwnerWorkspace({ children }: PropsWithChildren) {
  const desktop = useOwnerDesktop();
  const area = ownerWorkspaceArea(usePathname());
  return (
    <View style={styles.shell}>
      {desktop ? (
        <View style={styles.sidebar} accessibilityLabel="Điều hướng chủ khách sạn">
          <View style={styles.identity}>
            <Text style={styles.brand}>Booking Travel</Text>
            <Text style={styles.workspaceLabel}>Không gian chủ khách sạn</Text>
          </View>
          <ScrollView contentContainerStyle={styles.nav}>
            {OWNER_WORKSPACE_NAV.map((item) => {
              const active = item.id === area;
              return (
                <Link key={item.id} href={item.href} asChild>
                  <ControlPressable accessibilityRole="link" accessibilityState={{ selected: active }} aria-current={active ? 'page' : undefined} style={StyleSheet.flatten([styles.navItem, active && styles.navActive])}>
                    <OwnerTabIcon name={item.id} focused={active} />
                    <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
                  </ControlPressable>
                </Link>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      <View style={styles.main}>
        {desktop ? (
          <View style={styles.topbar}>
            <Link href="/hotel-owner/notifications" asChild>
              <ControlPressable accessibilityRole="link" style={styles.notification}>
                <Text style={styles.navLabel}>Thông báo</Text>
              </ControlPressable>
            </Link>
            <NavigationMenu label="Menu tài khoản" items={[
              { label: 'Tài khoản chủ khách sạn', href: '/hotel-owner/profile' },
              { label: 'Cài đặt thông báo', href: '/hotel-owner/notification-preferences' },
            ]} />
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: color.background },
  sidebar: { width: 232, backgroundColor: color.surface, borderRightColor: color.border, borderRightWidth: 1 },
  identity: { borderBottomColor: color.border, borderBottomWidth: 1, padding: space.xl, gap: space.xs },
  brand: { ...typography.heading, color: color.primary, fontFamily: typography.family.display },
  workspaceLabel: { ...typography.caption, color: color.muted, fontFamily: typography.family.regular },
  nav: { padding: space.md, gap: space.xs },
  navItem: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget.standard, paddingHorizontal: space.md, gap: space.sm, borderRadius: radius.md },
  navActive: { backgroundColor: interaction.selected.background, borderLeftWidth: 2, borderLeftColor: color.primary },
  navLabel: { ...typography.label, color: color.primary, fontFamily: typography.family.medium },
  navLabelActive: { fontFamily: typography.family.semibold },
  main: { flex: 1, minWidth: 0 },
  topbar: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm, minHeight: 60, alignItems: 'center', paddingHorizontal: space.xxl, borderBottomColor: color.border, borderBottomWidth: 1, backgroundColor: color.surface },
  notification: { minHeight: touchTarget.standard, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.md },
});
