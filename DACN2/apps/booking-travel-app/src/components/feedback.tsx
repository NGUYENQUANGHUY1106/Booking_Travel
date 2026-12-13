import { ActivityIndicator as NativeActivityIndicator, Modal as NativeModal, Platform, View, type ActivityIndicatorProps, type ModalProps } from 'react-native';
import { color } from '@/theme';
import { useReducedMotion } from '@/theme/use-reduced-motion';

export function ActivityIndicator({ animating = true, accessibilityLabel = 'Đang tải', size = 'small', color: tint, ...props }: ActivityIndicatorProps) {
  const reducedMotion = useReducedMotion();
  if (animating && reducedMotion) {
    const diameter = typeof size === "number" ? size : size === "large" ? 36 : 20;
    return <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} style={[{ alignItems: "center", justifyContent: "center" }, props.style]}>
      <View aria-hidden style={{ width: diameter, height: diameter, borderRadius: diameter / 2, borderWidth: 2, borderColor: tint ?? color.primary, borderRightColor: color.border }} />
    </View>;
  }
  return <NativeActivityIndicator
    {...props}
    accessibilityLabel={accessibilityLabel}
    animating={animating}
    color={tint}
    size={size}
  />;
}

export function Modal({ animationType = 'none', accessibilityLabel, ...props }: ModalProps & { accessibilityLabel?: string }) {
  const reducedMotion = useReducedMotion();
  const webLabel = Platform.OS === 'web' ? { accessibilityLabel } : {};
  return <NativeModal {...props} {...webLabel} animationType={reducedMotion ? 'none' : animationType} />;
}
