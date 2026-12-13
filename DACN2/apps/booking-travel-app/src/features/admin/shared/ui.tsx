import { ControlPressable, ValidationMessage, controlStyles } from '@/components/control';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useId, useState, type PropsWithChildren } from 'react';
import { Modal } from '@/components/feedback';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { breakpoint, color, interaction, radius, risk, semantic, shadow, space, touchTarget, typography } from '@/theme';
import { useControlFocus, useControlHover } from '@/theme/control-focus';
import { AdminText } from '../dashboard/components';
import { ADMIN_COLORS } from '../theme';

export function AdminPage({ title, subtitle, eyebrow, children, trailing, showDemoState = true }: PropsWithChildren<{ title: string; subtitle?: string; eyebrow?: string; trailing?: React.ReactNode; showDemoState?: boolean }>) {
  const { width } = useWindowDimensions();
  const mobile = width < breakpoint.tablet;
  const params = useLocalSearchParams<{ demoState?: string }>();
  const demoState = showDemoState ? params.demoState : undefined;
  const [retried, setRetried] = useState(false);
  return <View style={s.screen}>
    <ScrollView style={s.main} contentContainerStyle={[s.mainScroll, mobile && s.mainScrollMobile]} showsVerticalScrollIndicator={false}>
      <View style={s.content}>
        <View style={[s.heading, mobile && s.headingMobile]}>
          <View style={s.headingText}>
            {eyebrow && !mobile ? <AdminText style={s.eyebrow}>{eyebrow.toLocaleLowerCase("vi-VN").replace(/^./u, (letter) => letter.toLocaleUpperCase("vi-VN"))}</AdminText> : null}
            <AdminText accessibilityRole="header" weight="bold" style={s.title}>{title}</AdminText>
            {subtitle ? <AdminText style={s.subtitle}>{subtitle}</AdminText> : null}
          </View>
          {trailing ? <View style={s.headingAction}>{trailing}</View> : null}
        </View>
        {demoState === 'loading' ? <AdminSkeleton /> : demoState === 'error' && !retried ? <AdminCard title="Không thể tải dữ liệu"><AdminText>Vui lòng thử lại.</AdminText><AdminButton label="Thử lại" onPress={() => setRetried(true)} style={{ alignSelf: 'flex-start' }} /></AdminCard> : demoState === 'empty' ? <AdminCard><AdminText>Không có dữ liệu phù hợp.</AdminText></AdminCard> : children}
      </View>
    </ScrollView>
  </View>;
}

const CARD_TONES = {
  blue: semantic.info.surface,
  success: semantic.success.surface,
  yellow: semantic.warning.surface,
  purple: semantic.ai.surface,
  red: semantic.danger.surface,
  'risk-low': risk.low.surface,
  'risk-medium': risk.medium.surface,
  'risk-high': risk.high.surface,
} as const;

export function AdminCard({ title, children, tone = 'default', style }: PropsWithChildren<{ title?: string; tone?: 'default' | keyof typeof CARD_TONES; style?: object }>) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <View style={[s.card, tone !== 'default' && { backgroundColor: CARD_TONES[tone] }, style, mobile && s.cardMobile]}>{title ? <AdminText weight="semibold" accessibilityRole="header" style={s.cardTitle}>{title}</AdminText> : null}{children}</View>;
}

export function AdminButton({ label, onPress, variant = 'primary', disabled = false, selected, style }: { label: string; onPress: () => void; variant?: 'primary' | 'danger' | 'outline'; disabled?: boolean; selected?: boolean; style?: object }) {
  const { hovered, hoverHandlers } = useControlHover();
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  const outline = variant === "outline";
  return (
    <ControlPressable
      {...hoverHandlers}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      aria-pressed={selected}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.button,
        variant === "danger" && s.danger,
        outline && s.outline,
        selected && s.selectedButton,
        style,
        mobile && s.buttonMobile,
        hovered && !disabled && !selected && (outline ? s.hoverSurface : variant === "primary" && s.primaryHover),
        pressed && s.pressed,
        disabled && s.disabled,
      ]}
    >
      <AdminText weight="semibold" style={[s.buttonText, (outline || selected) && s.outlineText, disabled && s.disabledText]}>{label}</AdminText>
    </ControlPressable>
  );
}
export function AdminInput({ label, value, onChangeText, placeholder, error, secureTextEntry, keyboardType }: { label?: string; value: string; onChangeText: (value: string) => void; placeholder?: string; error?: string; secureTextEntry?: boolean; keyboardType?: 'default' | 'email-address' | 'numeric' }) {
  const errorId = useId();
  const { ring, ...focusHandlers } = useControlFocus();
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  return <View style={[s.inputWrap, mobile && s.inputWrapMobile]}>{label ? <AdminText weight="medium" style={s.label}>{label}</AdminText> : null}<TextInput aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} {...focusHandlers} accessibilityLabel={label || placeholder} placeholder={placeholder} placeholderTextColor={color.muted} value={value} onChangeText={onChangeText} secureTextEntry={secureTextEntry} keyboardType={keyboardType} style={[s.input, error && { borderColor: color.danger }, ring]} />{error ? <ValidationMessage nativeID={errorId}>{error}</ValidationMessage> : null}</View>;
}

export function AdminRow({ title, subtitle, status, tone = "neutral", onPress, leading }: {
  title: string; subtitle?: string; status?: string; tone?: "neutral" | keyof typeof semantic; onPress?: () => void; leading?: React.ReactNode;
}) {
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  const layout = [s.row, mobile && s.rowMobile];
  const content = <>
    <View style={[s.rowIdentity, mobile && s.rowIdentityMobile]}>
      {leading}
      <View style={s.rowBody}>
        <AdminText weight="semibold" style={s.rowTitle}>{title}</AdminText>
        {subtitle ? <AdminText style={s.rowSubtitle}>{subtitle}</AdminText> : null}
      </View>
    </View>
    {status ? <AdminText weight="semibold" style={[s.rowStatus, mobile && s.rowStatusMobile, tone !== "neutral" && { color: semantic[tone].text }]}>{status}</AdminText> : null}
    {onPress ? <AdminText accessible={false} aria-hidden style={s.rowArrow}>›</AdminText> : null}
  </>;
  return onPress ? (
    <ControlPressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [layout, pressed && s.hoverSurface, pressed && s.pressed]}>{content}</ControlPressable>
  ) : <View style={layout}>{content}</View>;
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
  return <Modal accessibilityLabel={title} animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.modalWrap, { paddingTop: Math.max(20, insets.top + 12), paddingBottom: Math.max(20, insets.bottom + 12) }]}><View accessibilityViewIsModal style={[s.modal, mobile && s.modalMobile]}><AdminText weight="bold" style={s.modalTitle}>{title}</AdminText><AdminText style={s.modalText}>{target}</AdminText><AdminText weight="semibold" style={s.label}>Bằng chứng cần kiểm tra</AdminText><AdminText style={s.modalText}>{evidence}</AdminText><AdminInput label={reasonRequired ? 'Lý do quyết định (bắt buộc)' : 'Lý do quyết định'} value={reason} onChangeText={setReason} placeholder="Ghi lý do và bằng chứng đã đối chiếu" error={error} /><AdminText style={s.auditNote}>{auditNote}</AdminText><View style={[s.modalActions, mobile && s.modalActionsMobile]}><AdminButton label="Hủy" variant="outline" onPress={close} style={mobile ? s.modalButtonMobile : s.modalButtonDesktop} /><AdminButton label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={confirm} style={mobile ? s.modalButtonMobile : s.modalButtonDesktop} /></View></View></ScrollView></KeyboardAvoidingView></Modal>;
}

export function AdminLink({ label, href }: { label: string; href: Href }) { return <AdminButton label={label} onPress={() => router.push(href)} />; }
export function openAdminScreen(section: string, id?: string) { router.push({ pathname: '/admin/[section]', params: { section, ...(id ? { id } : {}) } } as unknown as Href); }
export function openAdminDetail(kind: string, id: string) { router.push({ pathname: '/admin/detail/[kind]', params: { kind, id } } as unknown as Href); }

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ADMIN_COLORS.background },
  main: { flex: 1 },
  mainScroll: { padding: space.xxl, paddingBottom: space.section, minHeight: '100%', alignItems: 'center' },
  content: { width: '100%', maxWidth: 1160, minWidth: 0, gap: space.lg },
  mainScrollMobile: { paddingHorizontal: space.lg, paddingTop: space.lg },
  heading: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg, paddingBottom: space.lg, borderBottomWidth: 1, borderBottomColor: color.border },
  headingText: { flex: 1, minWidth: 0, gap: space.xs },
  eyebrow: { ...typography.caption, color: color.secondary },
  title: { ...typography.title, color: color.foreground },
  subtitle: { ...typography.caption, color: color.muted },
  headingAction: { flexShrink: 1, alignItems: 'flex-start' },
  headingMobile: { flexDirection: 'column', alignItems: 'stretch', gap: space.md },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, padding: space.lg, gap: space.md, minWidth: 0 },
  cardTitle: { ...typography.body, color: color.foreground },
  cardMobile: { width: '100%', flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minWidth: 0 },
  button: { minHeight: touchTarget.compact, minWidth: 0, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: color.primary, justifyContent: 'center', alignItems: 'center' }, danger: { backgroundColor: semantic.danger.solid }, outline: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl }, buttonText: { color: color.primaryForeground, ...typography.label, textAlign: 'center' }, outlineText: { color: color.primary },
  selectedButton: { backgroundColor: interaction.selected.background, borderWidth: 1, borderColor: interaction.selected.border },
  hoverSurface: { backgroundColor: interaction.hover }, primaryHover: { backgroundColor: color.primaryHover },
  pressed: { opacity: interaction.pressedOpacity }, disabled: { backgroundColor: interaction.disabled.background }, disabledText: { color: interaction.disabled.foreground },
  buttonMobile: { minWidth: 0, minHeight: 44, maxWidth: '100%', flexShrink: 1 },
  inputWrap: { gap: space.xs, flex: 1, minWidth: 180 },
  inputWrapMobile: { minWidth: 0, width: '100%', flex: 0, flexBasis: 'auto' },
  label: controlStyles.label, input: { ...controlStyles.input, minHeight: touchTarget.compact, borderRadius: radius.md },
  row: { minHeight: 48, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderBottomColor: color.border },
  rowTitle: { ...typography.label, color: color.foreground },
  rowSubtitle: { ...typography.caption, color: color.muted },
  rowStatus: { ...typography.caption, color: color.primary, textAlign: 'right', fontVariant: ['tabular-nums'], maxWidth: '42%' },
  rowStatusMobile: { textAlign: 'left', maxWidth: '100%' },
  rowArrow: { ...typography.heading, color: color.secondary },
  rowMobile: { flexWrap: 'wrap', gap: space.sm },
  rowIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowIdentityMobile: { flexBasis: '100%' },
  rowBody: { flex: 1, minWidth: 0, gap: space.xs },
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
