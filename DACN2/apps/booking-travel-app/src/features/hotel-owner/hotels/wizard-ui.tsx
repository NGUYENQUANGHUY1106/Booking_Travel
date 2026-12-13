import { ControlPressable, ValidationMessage, controlStyles } from '@/components/control';
import { color, radius, space, touchTarget, typography } from '@/theme';
import { useControlFocus } from '@/theme/control-focus';
import { router } from 'expo-router';
import { useId, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { InfoCard, OwnerButton, OwnerScaffold } from '../components/owner-ui';
import { ownerColors } from '../styles/tokens';

export function WizardStep({ title, number, subtitle, onBack, onExit, nextLabel = 'Lưu & tiếp tục', onNext, disabled, busy, children, testID }: { title: string; number: number; subtitle: string; onBack: () => void; onExit?: () => void; nextLabel?: string; onNext: () => void; disabled?: boolean; busy?: boolean; children: ReactNode; testID: string }) {
  return <OwnerScaffold title={title} testID={testID} footer={<OwnerButton label={busy ? 'Đang lưu...' : nextLabel} disabled={disabled || busy} onPress={onNext} />}>
    <View style={styles.navigation}><ControlPressable accessibilityRole="button" onPress={onBack} style={styles.navButton}><Text style={styles.navText}>‹ Quay lại</Text></ControlPressable>{onExit ? <ControlPressable accessibilityRole="button" onPress={onExit} style={styles.navButton}><Text style={styles.navText}>Lưu nháp & thoát</Text></ControlPressable> : null}</View>
    <InfoCard style={styles.stepCard}><Text style={styles.stepTitle}>Bước {number} / 5</Text><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>{[1, 2, 3, 4, 5].map((step) => <View key={step} style={[styles.segment, step === number && styles.current]} />)}</View><Text style={styles.muted}>{subtitle}</Text></InfoCard>
    {children}
  </OwnerScaffold>;
}

export function WizardSummary({ label, value, hint = 'Chạm để chỉnh sửa', onPress }: { label: string; value: string; hint?: string; onPress: () => void }) {
  return <View style={styles.group}><Text style={styles.label}>{label}</Text><ControlPressable accessibilityLabel={`${label}: ${value} ${hint}`} accessibilityRole="button" onPress={onPress} style={styles.summary}><Text style={styles.summaryValue}>{value}{" "}</Text><Text style={styles.muted}>{hint}</Text></ControlPressable></View>;
}

export function WizardField({ label, value, onChange, placeholder, multiline = false, error, keyboardType }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean; error?: string; keyboardType?: 'default' | 'decimal-pad' | 'email-address' | 'phone-pad' }) {
  const errorId = useId();
  const { ring, ...focusHandlers } = useControlFocus();
  return <View style={styles.group}><Text style={styles.label}>{label}</Text><TextInput aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} {...focusHandlers} accessibilityLabel={label} keyboardType={keyboardType} multiline={multiline} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={ownerColors.muted} style={[styles.input, multiline && styles.multiline, error && styles.inputError, ring]} value={value} />{error ? <ValidationMessage nativeID={errorId}>{error}</ValidationMessage> : null}</View>;
}

export function WizardNotice({ title, body, error = false, actionLabel, onAction }: { title: string; body: string; error?: boolean; actionLabel?: string; onAction?: () => void }) {
  return <InfoCard><Text style={[styles.stepTitle, error && styles.error]}>{title}</Text><Text style={styles.muted}>{body}</Text>{actionLabel && onAction ? <OwnerButton label={actionLabel} secondary onPress={onAction} /> : null}</InfoCard>;
}

export function leaveWizard() { router.replace('/hotel-owner/hotels'); }

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  navButton: { minHeight: touchTarget.standard, justifyContent: 'center' },
  navText: { color: ownerColors.primaryDark, fontSize: 14, fontFamily: typography.family.semibold },
  stepCard: { paddingVertical: space.md, gap: space.sm },
  track: { flexDirection: 'row', gap: space.xs },
  segment: { flex: 1, height: 4, borderRadius: radius.sm, backgroundColor: color.border },
  current: { backgroundColor: color.accent },
  stepTitle: { color: ownerColors.text, fontSize: 16, fontWeight: '600', lineHeight: 24 },
  muted: { color: ownerColors.muted, fontSize: 14, lineHeight: 20 },
  group: { gap: 8 },
  label: { color: ownerColors.text, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  summary: { minHeight: 72, backgroundColor: ownerColors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  summaryValue: { color: ownerColors.text, fontSize: 16, fontWeight: '600', lineHeight: 24 },
  input: controlStyles.input,
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  inputError: { borderColor: ownerColors.danger },
  error: { color: ownerColors.danger, fontSize: 13, lineHeight: 18 },
});
