import type { PropsWithChildren } from 'react';
import { ActivityIndicator } from '@/components/feedback';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ControlPressable } from '@/components/control';
import { color, interaction, radius, semantic, space, typography } from '@/theme';
import { useTravelerLanguage } from './display-preferences';
import { T } from './ui';

const STAGES = ['Lưu trú', 'Thông tin khách', 'Chi phí', 'Thanh toán'] as const;

export function BookingSteps({ stage }: { stage: 1 | 2 | 3 | 4 }) {
  const t = useTravelerLanguage();
  const label = `${t('Bước')} ${stage}/${STAGES.length} · ${t(STAGES[stage - 1])}`;
  return <View style={styles.steps}>
    <T weight="semibold" style={styles.stepLabel}>{label}</T>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>
      {STAGES.map((name, index) => <View key={name} style={[styles.segment, index === stage - 1 && styles.activeSegment]} />)}
    </View>
  </View>;
}

export function BookingFooter({ children }: PropsWithChildren) {
  const { bottom } = useSafeAreaInsets();
  return <View style={{ gap: space.sm, paddingBottom: Math.max(0, bottom - space.md) }}>{children}</View>;
}

export function BookingLine({ label, value, total = false }: { label: string; value: string; total?: boolean }) {
  const t = useTravelerLanguage();
  return <View style={[styles.line, total && styles.totalLine]}>
    <T weight={total ? 'semibold' : 'regular'} style={[styles.lineLabel, total && styles.totalLabel]}>{t(label)}</T>
    <T weight={total ? 'bold' : 'medium'} style={[styles.lineValue, total && styles.totalValue]}>{value}</T>
  </View>;
}

export function BookingNotice({ title, detail, tone = 'info', loading = false, children }: PropsWithChildren<{
  title: string;
  detail?: string;
  tone?: 'info' | 'warning' | 'danger' | 'success';
  loading?: boolean;
}>) {
  const t = useTravelerLanguage();
  const variant = semantic[tone];
  return <View style={[styles.notice, { backgroundColor: variant.surface, borderLeftColor: variant.text }]}>
    <View style={styles.noticeHeading}>
      {loading ? <ActivityIndicator size="small" color={variant.text} /> : null}
      <T accessibilityRole={tone === 'danger' ? 'alert' : 'header'} accessibilityLiveRegion="polite" weight="semibold" style={[styles.noticeTitle, { color: variant.text }]}>{t(title)}</T>
    </View>
    {detail ? <T style={[typography.label, { color: variant.text }]}>{t(detail)}</T> : null}
    {children}
  </View>;
}

export function BookingChoice({ title, detail, checked, onPress }: {
  title: string;
  detail: string;
  checked: boolean;
  onPress: () => void;
}) {
  const t = useTravelerLanguage();
  return <ControlPressable
    accessibilityRole="radio"
    accessibilityState={{ checked }}
    aria-checked={checked}
    onKeyDown={Platform.OS === 'web' ? (event) => {
      const { key } = event.nativeEvent;
      if (key === ' ' || key === 'Enter') {
        event.preventDefault();
        onPress();
      }
    } : undefined}
    accessibilityLabel={`${t(title)}. ${t(detail)}`}
    style={({ pressed }) => [styles.choice, checked && styles.choiceChecked, pressed && { opacity: interaction.pressedOpacity }]}
    onPress={onPress}
  >
    <View style={[styles.radio, checked && styles.radioChecked]}>{checked ? <View style={styles.radioDot} /> : null}</View>
    <View style={styles.choiceCopy}>
      <T weight="semibold" style={typography.label}>{t(title)}</T>
      <T style={[typography.caption, { color: color.muted }]}>{t(detail)}</T>
    </View>
  </ControlPressable>;
}

export const bookingStyles = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: color.border, padding: space.lg, gap: space.md },
  group: { gap: space.md },
  heading: { ...typography.heading, color: color.primary },
  editorialTitle: { ...typography.title, color: color.primary },
  description: { ...typography.label, color: color.muted },
  meta: { ...typography.caption, color: color.muted },
  hotel: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  hotelImage: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: color.surfaceSubtle },
  hotelCopy: { flex: 1, gap: space.xs },
  listHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },
  listTitle: { ...typography.body, color: color.primary, flexShrink: 1 },
  divider: { height: 1, backgroundColor: color.border },
});

const styles = StyleSheet.create({
  steps: { gap: space.sm, paddingVertical: space.xs },
  stepLabel: { ...typography.label, color: color.primary },
  track: { flexDirection: 'row', gap: space.xs },
  segment: { flex: 1, height: 4, borderRadius: radius.sm, backgroundColor: color.border },
  activeSegment: { backgroundColor: color.accent },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.md, rowGap: space.xs, paddingVertical: space.xs },
  lineLabel: { ...typography.label, color: color.muted, flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  lineValue: { ...typography.label, color: color.foreground, fontVariant: ['tabular-nums'], maxWidth: '100%', flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  totalLine: { paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.border },
  totalLabel: { color: color.primary },
  totalValue: { ...typography.heading, color: color.primary },
  notice: { padding: space.lg, borderRadius: radius.md, borderLeftWidth: 4, gap: space.sm },
  noticeHeading: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  noticeTitle: { ...typography.label, flexShrink: 1 },
  choice: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.md, padding: space.lg },
  choiceChecked: { backgroundColor: interaction.selected.background, borderColor: interaction.selected.border },
  choiceCopy: { flex: 1, gap: space.xs },
  radio: { width: 20, height: 20, borderRadius: radius.round, borderWidth: 1, borderColor: color.borderControl, alignItems: 'center', justifyContent: 'center' },
  radioChecked: { borderWidth: 2, borderColor: color.primary },
  radioDot: { width: 8, height: 8, borderRadius: radius.round, backgroundColor: color.primary },
});
