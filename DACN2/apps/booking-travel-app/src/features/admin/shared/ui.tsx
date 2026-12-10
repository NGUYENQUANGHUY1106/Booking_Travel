import { ControlPressable, ValidationMessage, controlStyles } from '@/components/control';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { breakpoint, color, interaction, radius, risk, semantic, shadow, space, touchTarget, typography } from '@/theme';
import { useControlFocus, useControlHover } from '@/theme/control-focus';
import { AdminText } from '../dashboard/components';
import { ADMIN_COLORS } from '../theme';

export function AdminPage({ title, subtitle = 'Dữ liệu minh họa · quyết định được ghi nhận và truy vết', eyebrow = 'QUẢN TRỊ HỆ THỐNG', children, trailing }: PropsWithChildren<{ title: string; subtitle?: string; eyebrow?: string; trailing?: React.ReactNode }>) {
  const { width } = useWindowDimensions();
  const mobile = width < breakpoint.tablet;
  const { demoState } = useLocalSearchParams<{ demoState?: string }>();
  const [retried, setRetried] = useState(false);
  return <View style={s.screen}>
    <ScrollView style={s.main} contentContainerStyle={[s.mainScroll, mobile && s.mainScrollMobile]} showsVerticalScrollIndicator={false}>
      <View style={s.content}>
        <View style={[s.heading, mobile && s.headingMobile]}>
          <View style={{ flex: 1, minWidth: 0 }}>{!mobile ? <AdminText weight="semibold" style={s.eyebrow}>{eyebrow}</AdminText> : null}<AdminText accessibilityRole="header" weight="bold" style={s.title}>{title}</AdminText><AdminText style={s.subtitle}>{subtitle}</AdminText></View>
          {trailing}
        </View>
        {demoState === 'loading' ? <AdminSkeleton /> : demoState === 'error' && !retried ? <AdminCard title="Không thể tải dữ liệu"><AdminText>Vui lòng thử lại.</AdminText><AdminButton label="Thử lại" onPress={() => setRetried(true)} style={{ alignSelf: 'flex-start' }} /></AdminCard> : demoState === 'empty' ? <AdminCard><AdminText>Không có dữ liệu phù hợp.</AdminText></AdminCard> : children}
      </View>
    </ScrollView>
  </View>;
}

const CARD_TONES = {
  blue: semantic.info.surface,
  yellow: semantic.warning.surface,
  purple: semantic.ai.surface,
  red: semantic.danger.surface,
  'risk-low': risk.low.surface,
  'risk-medium': risk.medium.surface,
  'risk-high': risk.high.surface,
} as const;

export function AdminCard({ title, children, tone = 'default', style }: PropsWithChildren<{ title?: string; tone?: 'default' | keyof typeof CARD_TONES; style?: object }>) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <View style={[s.card, tone !== 'default' && { backgroundColor: CARD_TONES[tone] }, style, mobile && s.cardMobile]}>{title ? <AdminText weight="semibold" style={s.cardTitle}>{title}</AdminText> : null}{children}</View>;
}

export function AdminButton({ label, onPress, variant = 'primary', disabled = false, style }: { label: string; onPress: () => void; variant?: 'primary' | 'danger' | 'outline'; disabled?: boolean; style?: object }) {
  const { hovered, hoverHandlers } = useControlHover();
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <ControlPressable {...hoverHandlers} accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => [s.button, variant === 'danger' && s.danger, variant === 'outline' && s.outline, style, mobile && s.buttonMobile, hovered && !disabled && (variant === 'outline' ? s.hoverSurface : variant === 'primary' && s.primaryHover), pressed && s.pressed, disabled && s.disabled]}><AdminText weight="semibold" style={[s.buttonText, variant === 'outline' && s.outlineText, disabled && s.disabledText]}>{label}</AdminText></ControlPressable>;
}

export function AdminInput({ label, value, onChangeText, placeholder, error, secureTextEntry, keyboardType }: { label?: string; value: string; onChangeText: (value: string) => void; placeholder?: string; error?: string; secureTextEntry?: boolean; keyboardType?: 'default' | 'email-address' | 'numeric' }) {
  const { ring, ...focusHandlers } = useControlFocus();
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <View style={[s.inputWrap, mobile && s.inputWrapMobile]}>{label ? <AdminText weight="medium" style={s.label}>{label}</AdminText> : null}<TextInput {...focusHandlers} accessibilityLabel={label || placeholder} placeholder={placeholder} placeholderTextColor={color.muted} value={value} onChangeText={onChangeText} secureTextEntry={secureTextEntry} keyboardType={keyboardType} style={[s.input, error && { borderColor: color.danger }, ring]} />{error ? <ValidationMessage>{error}</ValidationMessage> : null}</View>;
}

export function AdminRow({ title, subtitle, status, onPress, leading }: { title: string; subtitle?: string; status?: string; onPress?: () => void; leading?: React.ReactNode }) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <ControlPressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={({ pressed }) => [s.row, mobile && s.rowMobile, pressed && { opacity: interaction.pressedOpacity }]}>{leading}<View style={[s.rowBody, mobile && s.rowBodyMobile]}><AdminText weight="semibold" style={s.rowTitle}>{title}</AdminText>{subtitle ? <AdminText style={s.rowSubtitle}>{subtitle}</AdminText> : null}</View>{status ? <AdminText weight="semibold" style={s.rowStatus}>{status}</AdminText> : null}</ControlPressable>;
}

export function AdminEmpty({ onRefresh }: { onRefresh?: () => void }) {
  return (
    <View style={s.empty}>
      <AdminText accessibilityRole="header" weight="semibold" style={s.emptyTitle}>Không có yêu cầu đang chờ</AdminText>
      <AdminText style={s.emptyDetail}>Hàng chờ đã được xử lý.</AdminText>
      {onRefresh ? <AdminButton label="Làm mới" onPress={onRefresh} variant="outline" /> : null}
    </View>
  );
}

export function AdminSkeleton() {
  return (
    <View accessible accessibilityLabel="Đang tải dữ liệu" accessibilityState={{ busy: true }} style={s.skeleton}>
      {[96, 164, 80].map((height) => <View key={height} style={[s.skeletonBlock, { height }]} />)}
    </View>
  );
}

export function AdminDecisionDialog({ visible, title, target, evidence, reasonRequired = false, confirmLabel, danger = false, auditNote = 'Quyết định sẽ được ghi vào nhật ký minh họa.', onCancel, onConfirm }: { visible: boolean; title: string; target: string; evidence: string; reasonRequired?: boolean; confirmLabel: string; danger?: boolean; auditNote?: string; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const close = () => { setReason(''); setError(''); onCancel(); };
  const confirm = () => { if (reasonRequired && !reason.trim()) { setError('Vui lòng nhập lý do quyết định.'); return; } onConfirm(reason.trim()); setReason(''); setError(''); };
  return <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.modalWrap, { paddingTop: Math.max(20, insets.top + 12), paddingBottom: Math.max(20, insets.bottom + 12) }]}><View accessibilityViewIsModal style={[s.modal, mobile && s.modalMobile]}><AdminText weight="bold" style={s.modalTitle}>{title}</AdminText><AdminText style={s.modalText}>{target}</AdminText><AdminText weight="semibold" style={s.label}>Bằng chứng cần kiểm tra</AdminText><AdminText style={s.modalText}>{evidence}</AdminText><AdminInput label={reasonRequired ? 'Lý do quyết định (bắt buộc)' : 'Lý do quyết định'} value={reason} onChangeText={setReason} placeholder="Ghi lý do và bằng chứng đã đối chiếu" error={error} /><AdminText style={s.auditNote}>{auditNote}</AdminText><View style={[s.modalActions, mobile && s.modalActionsMobile]}><AdminButton label="Hủy" variant="outline" onPress={close} style={mobile ? s.modalButtonMobile : s.modalButtonDesktop} /><AdminButton label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={confirm} style={mobile ? s.modalButtonMobile : s.modalButtonDesktop} /></View></View></ScrollView></KeyboardAvoidingView></Modal>;
}

export function AdminLink({ label, href }: { label: string; href: Href }) { return <AdminButton label={label} onPress={() => router.push(href)} />; }
export function openAdminScreen(section: string, id?: string) { router.push({ pathname: '/admin/[section]', params: { section, ...(id ? { id } : {}) } } as unknown as Href); }
export function openAdminDetail(kind: string, id: string) { router.push({ pathname: '/admin/detail/[kind]', params: { kind, id } } as unknown as Href); }

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ADMIN_COLORS.background },
  main: { flex: 1 }, mainScroll: { padding: 24, minHeight: '100%', alignItems: 'center' }, content: { width: '100%', maxWidth: 1120, gap: space.lg },
  mainScrollMobile: { padding: space.lg },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 1 }, eyebrow: { fontSize: 10, lineHeight: 14, letterSpacing: 0.6, color: color.primary, marginBottom: 16 }, title: { fontSize: 24, lineHeight: 32, color: color.foreground }, subtitle: { fontSize: 12, lineHeight: 18, color: color.muted, marginTop: 8 },
  headingMobile: { flexWrap: 'wrap', alignItems: 'flex-start' },
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md }, cardTitle: { fontSize: 16, lineHeight: 24, color: color.foreground },
  cardMobile: { width: '100%', flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minWidth: 0 },
  button: { minHeight: touchTarget.compact, minWidth: 140, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: color.primary, justifyContent: 'center', alignItems: 'center' }, danger: { backgroundColor: semantic.danger.solid }, outline: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl }, buttonText: { color: color.primaryForeground, ...typography.label, textAlign: 'center' }, outlineText: { color: color.primary },
  hoverSurface: { backgroundColor: interaction.hover }, primaryHover: { backgroundColor: color.primaryHover },
  pressed: { opacity: interaction.pressedOpacity }, disabled: { backgroundColor: interaction.disabled.background }, disabledText: { color: interaction.disabled.foreground },
  buttonMobile: { minWidth: 0, minHeight: 44, maxWidth: '100%', flexShrink: 1 },
  inputWrap: { gap: 5, flex: 1, minWidth: 180 },
  inputWrapMobile: { minWidth: 0, width: '100%', flex: 0, flexBasis: 'auto' },
  label: controlStyles.label, input: { ...controlStyles.input, minHeight: touchTarget.compact, borderRadius: radius.md },
  row: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }, rowTitle: { fontSize: 14, lineHeight: 20, color: color.foreground }, rowSubtitle: { fontSize: 12, lineHeight: 18, color: color.muted }, rowStatus: { fontSize: 12, color: color.warning },
  rowMobile: { flexDirection: 'column', alignItems: 'flex-start', gap: 6, borderBottomWidth: 1, borderBottomColor: ADMIN_COLORS.border },
  rowBody: { flex: 1, minWidth: 0, gap: 3 },
  rowBodyMobile: { flexGrow: 0, flexShrink: 0, width: '100%' },
  empty: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 192, padding: space.xxl, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, backgroundColor: color.surface },
  emptyTitle: { ...typography.heading, textAlign: 'center' },
  emptyDetail: { ...typography.label, color: color.muted, textAlign: 'center', marginBottom: space.sm },
  skeleton: { gap: space.lg },
  skeletonBlock: { borderRadius: radius.lg, backgroundColor: color.surfaceSubtle },
  overlay: { flex: 1, backgroundColor: color.scrim, justifyContent: 'center' }, modalWrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 }, modal: { width: '100%', maxWidth: 440, borderRadius: radius.overlay, padding: space.xxl, backgroundColor: color.surfaceElevated, gap: space.lg, ...shadow.overlay }, modalTitle: { fontSize: 20, color: color.foreground }, modalText: { fontSize: 14, lineHeight: 20, color: color.muted }, auditNote: { fontSize: 12, color: color.muted }, modalActions: { flexDirection: 'row', gap: 10 },
  modalMobile: { padding: 18 },
  modalActionsMobile: { flexDirection: 'column' },
  modalButtonDesktop: { flex: 1 },
  modalButtonMobile: { width: '100%' },
});
export const adminUiStyles = s;
