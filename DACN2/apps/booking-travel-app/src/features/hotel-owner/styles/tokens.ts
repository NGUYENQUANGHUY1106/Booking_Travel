import { chart, color, interaction, semantic, space, typography } from '../../../theme';

export const ownerColors = {
  background: color.background,
  surface: color.surface,
  primary: color.primary,
  primaryDark: color.primaryHover,
  primarySoft: color.primarySoft,
  modernPrimary: color.primary,
  text: color.foreground,
  textModern: color.foreground,
  muted: color.muted,
  mutedModern: color.muted,
  border: color.border,
  success: color.success,
  warning: color.warning,
  danger: color.danger,
  yellowSoft: semantic.warning.surface,
  blueStatus: semantic.info.surface,
  aiSoft: semantic.ai.surface,
  aiModernSoft: semantic.ai.surface,
  ai: color.ai,
  disabled: interaction.disabled.background,
  dashboardCard: color.surfaceSubtle,
  chartBar: chart.comparison,
  navigationMuted: color.muted,
} as const;

export const OWNER_FONT = typography.family;

export const ownerSpacing = {
  screen: space.lg,
  card: space.lg,
  gap: space.md,
} as const;
