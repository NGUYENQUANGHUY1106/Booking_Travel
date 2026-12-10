import { Stack } from 'expo-router';
import { DisplayPreferencesProvider } from '@/features/traveler/display-preferences';

export default function UserLayout() {
  return <DisplayPreferencesProvider><Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} /></DisplayPreferencesProvider>;
}
