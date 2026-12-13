import { useReducedMotion } from "@/theme/use-reduced-motion";
import { Stack } from 'expo-router';

export default function OwnerApplicationLayout() {
  const reducedMotion = useReducedMotion();
  return <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? 'none' : 'slide_from_right' }} />;
}
