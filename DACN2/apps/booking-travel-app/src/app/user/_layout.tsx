import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { DisplayPreferencesProvider } from '@/features/traveler/display-preferences';

export default function UserLayout() {
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!loaded && !error) return null;
  return <DisplayPreferencesProvider><Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} /></DisplayPreferencesProvider>;
}
