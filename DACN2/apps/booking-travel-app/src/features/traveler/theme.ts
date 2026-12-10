import { color, semantic, space, typography } from '../../theme';

export const colors = {
  primary: color.primary,
  primaryDark: color.primaryHover,
  primaryLight: color.primarySoft,
  ink: color.foreground,
  navy: color.primary,
  muted: color.muted,
  gray: color.muted,
  line: color.border,
  background: color.background,
  white: color.surface,
  violet: semantic.ai.solid,
  violetLight: semantic.ai.surface,
  green: color.success,
  orange: color.warning,
  error: color.danger,
} as const;

export const font = typography.family;
export const spacing = space;
