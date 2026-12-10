export const brand = {
  primary: '#14213D',
  secondary: '#344E6C',
  accent: '#C6A15B',
  background: '#FAF8F3',
  foreground: '#1F2937',
  surface: '#FFFFFF',
  border: '#E5E0D6',
  muted: '#64748B',
} as const;

export const neutral = {
  0: brand.surface,
  50: brand.background,
  100: '#F3EFE7',
  200: brand.border,
  300: '#D4CEC2',
  400: '#A49F95',
  500: '#817A6E',
  600: '#665F54',
  700: '#504A42',
  800: '#36322D',
  900: '#26221E',
} as const;

export const semantic = {
  success: { text: '#176044', surface: '#EBF4EE', solid: '#176044', foreground: neutral[0] },
  warning: { text: '#7C470F', surface: '#FAEFD7', solid: '#7C470F', foreground: neutral[0] },
  danger: { text: '#A1252C', surface: '#FAECEB', solid: '#A1252C', foreground: neutral[0] },
  info: { text: '#235575', surface: '#EAF2F7', solid: '#235575', foreground: neutral[0] },
  critical: { text: '#781C2B', surface: '#F6E5E9', solid: '#781C2B', foreground: neutral[0] },
  ai: { text: '#514371', surface: '#F1EDF5', solid: '#514371', foreground: neutral[0] },
} as const;

export const color = {
  ...brand,
  primaryHover: '#243757',
  primaryPressed: '#0C1529',
  primaryForeground: neutral[0],
  primarySoft: '#EDF0F6',
  secondaryForeground: neutral[0],
  accentForeground: brand.primary,
  accentText: '#76571F',
  surfaceElevated: neutral[0],
  surfaceSubtle: neutral[100],
  muted: '#5D6B80',
  borderControl: '#817A6E',
  focusRing: '#235575',
  focusRingInverse: '#FFFFFF',
  scrim: 'rgba(20, 33, 61, 0.56)',
  success: semantic.success.text,
  warning: semantic.warning.text,
  danger: semantic.danger.text,
  info: semantic.info.text,
  critical: semantic.critical.text,
  ai: semantic.ai.text,
} as const;

export const interaction = {
  hover: color.surfaceSubtle,
  selected: { background: color.primarySoft, foreground: color.primary, border: color.primary },
  disabled: { background: neutral[200], foreground: neutral[700] },
  pressedOpacity: 0.84,
} as const;

export const typography = {
  family: {
    regular: 'BeVietnamPro_400Regular',
    medium: 'BeVietnamPro_500Medium',
    semibold: 'BeVietnamPro_600SemiBold',
    bold: 'BeVietnamPro_700Bold',
    display: 'PlayfairDisplay_600SemiBold',
  },
  caption: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 16, lineHeight: 24 },
  heading: { fontSize: 20, lineHeight: 28 },
  title: { fontSize: 24, lineHeight: 32 },
  editorial: { fontSize: 28, lineHeight: 36 },
  hero: { fontSize: 32, lineHeight: 40 },
  heroWide: { fontSize: 48, lineHeight: 56 },
} as const;

export const space = { none: 0, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, section: 40, page: 48 } as const;
export const radius = { sm: 4, md: 8, lg: 12, xl: 16, overlay: 24, round: 999 } as const;
export const shadow = {
  raised: { boxShadow: '0px 2px 8px rgba(20, 33, 61, 0.08)' },
  overlay: { boxShadow: '0px 8px 24px rgba(20, 33, 61, 0.16)' },
} as const;
export const motion = { instant: 0, fast: 120, standard: 180, overlay: 240, easing: [0.2, 0, 0, 1] } as const;
export const breakpoint = { compact: 360, tablet: 768, desktop: 1024, wide: 1440 } as const;
export const focus = { width: 2, offset: 2, ring: color.focusRing, inverse: color.focusRingInverse } as const;
export const touchTarget = { standard: 44, compact: 40 } as const;

export const chart = {
  series: [brand.primary, '#276750', '#8C5E17', '#7F4369', '#315E87', '#935033'],
  comparison: '#697C98',
  grid: color.border,
  label: color.muted,
} as const;

export const risk = {
  low: semantic.info,
  medium: semantic.warning,
  high: semantic.danger,
  critical: semantic.critical,
} as const;
