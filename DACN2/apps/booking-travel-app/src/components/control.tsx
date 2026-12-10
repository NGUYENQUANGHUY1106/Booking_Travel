import { Pressable, StyleSheet, Text, type PressableProps, type TextProps } from 'react-native';
import { color, focus, radius, space, touchTarget, typography } from '@/theme';
import { useControlFocus } from '@/theme/control-focus';

export function ControlPressable({ onFocus, onBlur, style, inverseFocus = false, ...props }: PressableProps & { inverseFocus?: boolean }) {
  const { ring, onFocus: showRing, onBlur: hideRing } = useControlFocus();

  return (
    <Pressable
      {...props}
      onFocus={(event) => { showRing(); onFocus?.(event); }}
      onBlur={(event) => { hideRing(); onBlur?.(event); }}
      style={(state) => [typeof style === 'function' ? style(state) : style, !props.disabled && ring, !props.disabled && ring && inverseFocus && controlStyles.inverseFocus]}
    />
  );
}

export function ValidationMessage({ style, ...props }: TextProps) {
  return <Text accessibilityLiveRegion="polite" {...props} style={[controlStyles.error, style]} />;
}

export const controlStyles = StyleSheet.create({
  inverseFocus: { outlineColor: focus.inverse },
  input: {
    minHeight: touchTarget.standard,
    borderWidth: 1,
    borderColor: color.borderControl,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: color.surface,
    color: color.foreground,
    fontFamily: typography.family.regular,
    ...typography.label,
  },
  label: {
    color: color.foreground,
    fontFamily: typography.family.semibold,
    ...typography.label,
  },
  error: {
    color: color.danger,
    fontFamily: typography.family.regular,
    ...typography.caption,
  },
});
