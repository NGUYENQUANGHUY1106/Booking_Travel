import type { KeyboardEvent } from "react";
import { Platform, Pressable, StyleSheet, Text, type PressableProps, type TextProps } from 'react-native';
import { color, focus, radius, space, touchTarget, typography } from '@/theme';
import { useControlFocus } from '@/theme/control-focus';

const radioDirection: Record<string, number | undefined> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function ControlPressable({ onFocus, onBlur, style, inverseFocus = false, ...props }: PressableProps & { inverseFocus?: boolean }) {
  const role = props.accessibilityRole ?? "button";
  const usesSpace = role === "checkbox" || role === "radio" || role === "switch" || role === "tab";
  const webKeys: Pick<PressableProps, "onKeyDown"> = Platform.OS === "web" && usesSpace ? {
    onKeyDown(event) {
      props.onKeyDown?.(event);
      const keyEvent = event as unknown as KeyboardEvent<HTMLElement>;
      if (props.disabled || keyEvent.defaultPrevented) return;
      if (keyEvent.key === " ") {
        keyEvent.preventDefault();
        if (!keyEvent.repeat) keyEvent.currentTarget.click();
        return;
      }
      const direction = radioDirection[keyEvent.key];
      if (role !== "radio" || direction === undefined) return;
      const group = keyEvent.currentTarget.closest("[role=radiogroup]");
      if (!group) return;
      const options = [...group.querySelectorAll<HTMLElement>('[role=radio]:not([aria-disabled="true"])')];
      const index = options.indexOf(keyEvent.currentTarget);
      if (index < 0) return;
      keyEvent.preventDefault();
      const next = options[(index + direction + options.length) % options.length];
      next.focus();
      next.click();
    },
  } : {};
  const { ring, onFocus: showRing, onBlur: hideRing } = useControlFocus();

  return (
    <Pressable
      accessibilityRole={role}
      aria-checked={usesSpace && role !== "tab" ? props.accessibilityState?.checked : undefined}
      aria-selected={role === "tab" ? props.accessibilityState?.selected : undefined}
      {...props}
      {...webKeys}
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
