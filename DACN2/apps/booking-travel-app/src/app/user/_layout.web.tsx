import { Stack } from 'expo-router';

import { DisplayPreferencesProvider } from '@/features/traveler/display-preferences';
import { WebAppShell } from '@/features/traveler/WebAppShell.web';
import { useReducedMotion } from '@/theme/use-reduced-motion';

export default function UserWebLayout() {
  const reducedMotion = useReducedMotion();
  return <DisplayPreferencesProvider><WebAppShell>
    <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? 'none' : 'slide_from_right' }} />
  </WebAppShell></DisplayPreferencesProvider>;
}
