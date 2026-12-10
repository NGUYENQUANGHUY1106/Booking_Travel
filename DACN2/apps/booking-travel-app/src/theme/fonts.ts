import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular';
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium';
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold';
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold';
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display/600SemiBold';
import { typography } from './index';

export const APP_FONTS = {
  [typography.family.regular]: BeVietnamPro_400Regular,
  [typography.family.medium]: BeVietnamPro_500Medium,
  [typography.family.semibold]: BeVietnamPro_600SemiBold,
  [typography.family.bold]: BeVietnamPro_700Bold,
  [typography.family.display]: PlayfairDisplay_600SemiBold,
};
