import { router, usePathname } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { Modal } from '@/components/feedback';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ControlPressable } from '@/components/control';
import { Breadcrumb } from '@/components/layout-navigation';
import { breakpoint, color, radius, semantic, space, touchTarget, typography } from '@/theme';
import { useTravelerStore } from '@/features/traveler/store';
import { ADMIN_NAVIGATION, AdminSidebar, adminSectionFromPath, adminTitleFromPath } from '../dashboard/components';
import { FraudRealtimeProvider } from '../fraud/realtime';
import { useFraudSummary } from '../fraud/api';

export function AdminShell({ children }: PropsWithChildren) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const email = useTravelerStore((state) => state.session?.email);
  const apiMode = useTravelerStore((state) => state.session?.mode === 'api');
  const logout = useTravelerStore((state) => state.logout);
  const fraudSummary = useFraudSummary();
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const desktop = width >= breakpoint.desktop;
  const drawerOpen = !desktop && drawerPath === pathname;
  const closeDrawer = () => setDrawerPath(null);
  const active = ADMIN_NAVIGATION.find((item) => item.id === adminSectionFromPath(pathname));
  const showParent = desktop && pathname.startsWith('/admin/detail/') && active?.id !== 'overview';
  const title = adminTitleFromPath(pathname);
  const fraudCount = fraudSummary.data?.badgeCount ?? 0;

  const handleLogout = () => {
    closeDrawer();
    logout();
    router.replace('/auth/login');
  };

  return (
    <FraudRealtimeProvider>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safe}>
        <View onLayout={desktop && drawerPath !== null ? closeDrawer : undefined} style={styles.screen}>
          {desktop ? <AdminSidebar compact={false} apiMode={apiMode} email={email} onLogout={handleLogout} onUnavailable={() => {}} /> : null}
          <View style={styles.main}>
            <View style={styles.header}>
              {!desktop ? (
                <ControlPressable accessibilityLabel="Mở menu Admin" accessibilityRole="button" accessibilityState={{ expanded: drawerOpen }} aria-expanded={drawerOpen} onPress={() => setDrawerPath(pathname)} style={styles.menuButton}>
                  <View style={styles.menuLines}><View style={styles.menuLine} /><View style={styles.menuLine} /><View style={styles.menuLine} /></View>
                </ControlPressable>
              ) : null}
              <View style={styles.titleGroup}>
                {active && showParent ? <Breadcrumb label={active.label} href={active.href} /> : null}
                <Text style={styles.headerTitle}>{title}</Text>
              </View>
              {apiMode && active?.id !== 'fraud' ? (
                <ControlPressable accessibilityRole="button" accessibilityLabel={fraudCount > 0 ? `Cảnh báo AI ${fraudCount} chưa xem` : 'Cảnh báo AI'} onPress={() => router.push('/admin/fraud')} style={styles.alert}>
                  <Text style={styles.alertLabel}>Cảnh báo AI{" "}</Text>
                  {fraudCount > 0 ? <Text aria-hidden style={styles.alertCount}>{fraudCount}</Text> : null}
                </ControlPressable>
              ) : null}
            </View>
            <View style={styles.content}>{children}</View>
          </View>
        </View>
        <Modal accessibilityLabel="Điều hướng Admin" visible={drawerOpen} transparent animationType="none" onRequestClose={closeDrawer}>
          <View style={styles.overlay}>
            <Pressable accessible={false} focusable={false} style={StyleSheet.absoluteFill} onPress={closeDrawer} />
            <SafeAreaView accessibilityViewIsModal edges={['top', 'bottom', 'left']} style={[styles.drawer, { width: Math.min(316, width - 32) }]}>
              <AdminSidebar compact={false} mobile apiMode={apiMode} email={email} onLogout={handleLogout} onNavigate={closeDrawer} onClose={closeDrawer} onUnavailable={() => {}} />
            </SafeAreaView>
          </View>
        </Modal>
      </SafeAreaView>
    </FraudRealtimeProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.surface },
  screen: { flex: 1, flexDirection: 'row', backgroundColor: color.background },
  main: { flex: 1, minWidth: 0 },
  content: { flex: 1 },
  header: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border },
  menuButton: { height: touchTarget.standard, width: touchTarget.standard, alignItems: 'center', justifyContent: 'center' },
  menuLines: { gap: space.xs },
  menuLine: { width: space.xl, height: 2, borderRadius: radius.sm, backgroundColor: color.primary },
  titleGroup: { flex: 1, minWidth: 0, paddingVertical: space.xs },
  headerTitle: { color: color.foreground, fontFamily: typography.family.semibold, ...typography.label },
  alert: { minHeight: touchTarget.standard, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.md },
  alertCount: { color: color.warning, backgroundColor: semantic.warning.surface, paddingHorizontal: space.xs, borderRadius: radius.sm, fontFamily: typography.family.semibold, ...typography.caption },
  alertLabel: { color: color.warning, fontFamily: typography.family.semibold, ...typography.caption },
  overlay: { flex: 1, backgroundColor: color.scrim, flexDirection: 'row' },
  drawer: { backgroundColor: color.primary },
});
