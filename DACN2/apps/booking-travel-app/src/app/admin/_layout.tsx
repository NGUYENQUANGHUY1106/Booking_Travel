import { Redirect, Stack } from 'expo-router';
import { useEffect, useState } from 'react';

import { canOpenAdminDashboard, isAdminDemoEnabled } from '@/features/admin/session';
import { AdminShell } from '@/features/admin/shared/AdminShell';
import { useTravelerStore } from '@/features/traveler/store';

export default function AdminLayout() {
  const session = useTravelerStore((state) => state.session);
  const [hydrated, setHydrated] = useState(useTravelerStore.persist.hasHydrated());

  useEffect(() => useTravelerStore.persist.onFinishHydration(() => setHydrated(true)), []);

  if (!hydrated) return null;
  const demoEnabled = __DEV__ && isAdminDemoEnabled(process.env.EXPO_PUBLIC_ENABLE_ADMIN_DEMO);
  if (!canOpenAdminDashboard(session?.role, demoEnabled, session?.mode)) return <Redirect href="/auth/login" />;
  return <AdminShell><Stack screenOptions={{ headerShown: false }} /></AdminShell>;
}
