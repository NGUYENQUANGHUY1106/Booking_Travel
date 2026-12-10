import { chart, color, typography } from '../../theme';

export const ADMIN_COLORS = {
  sidebar: color.primary,
  sidebarActive: color.secondary,
  primary: color.primary,
  background: color.background,
  surface: color.surface,
  heading: color.foreground,
  secondaryText: color.muted,
  border: color.border,
  positive: color.success,
  warning: color.warning,
  chartLight: chart.comparison,
} as const;

export const ADMIN_FONT = typography.family;
