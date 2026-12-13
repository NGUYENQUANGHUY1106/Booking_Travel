import { Stack } from 'expo-router';
import { DisplayPreferencesProvider } from '@/features/traveler/display-preferences';

import { useReducedMotion } from "@/theme/use-reduced-motion";

export default function UserLayout() {
  const reducedMotion = useReducedMotion();
  return <DisplayPreferencesProvider><Stack screenOptions={{ headerShown: false, animation: reducedMotion ? "none" : "slide_from_right" }} /></DisplayPreferencesProvider>;
}
