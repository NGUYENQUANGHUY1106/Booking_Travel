import { ValidationMessage, controlStyles } from '@/components/control';
import { useControlFocus } from '@/theme/control-focus';
import { breakpoint, color, radius, shadow, space } from '@/theme';
import { Modal } from '@/components/feedback';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';

import { AdminText } from '../dashboard/components';
import { AdminButton } from '../shared/ui';
import { displayId } from '../shared/display-id';
import type { OwnerReviewDetail } from './api';

export function DecisionDialog({ application, decision, reason, setReason, error, busy, onCancel, onConfirm }: {
  application: OwnerReviewDetail;
  decision: 'APPROVE' | 'REJECT' | null;
  reason: string;
  setReason: (value: string) => void;
  error: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { ring, ...focusHandlers } = useControlFocus();
  const mobile = useWindowDimensions().width < breakpoint.tablet;
  const title = decision === 'APPROVE' ? 'Xác nhận phê duyệt chủ khách sạn' : 'Từ chối xác minh chủ khách sạn';
  return <Modal accessibilityLabel={title} visible={decision !== null} transparent animationType="fade" onRequestClose={onCancel}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <AdminText weight="bold" style={styles.title}>{title}</AdminText>
          <AdminText>{decision === 'APPROVE' ? 'Bạn có chắc muốn phê duyệt hồ sơ này? Người đăng ký sẽ được cấp quyền Chủ khách sạn sau khi xác minh thành công.' : 'Vui lòng cung cấp lý do rõ ràng để người đăng ký có thể chỉnh sửa và gửi lại hồ sơ.'}</AdminText>
          <View style={styles.summary}>
            <AdminText weight="semibold">{application.user.fullName} · {application.businessName}</AdminText>
            <AdminText style={styles.muted}>Mã hồ sơ: {displayId(application.id)} · Chờ duyệt · Phiên bản {application.version}</AdminText>
          </View>
          <AdminText weight="semibold">{decision === 'REJECT' ? 'Lý do từ chối (bắt buộc)' : 'Ghi chú xét duyệt (không bắt buộc)'}</AdminText>
          <TextInput {...focusHandlers} accessibilityLabel="Lý do xét duyệt" multiline textAlignVertical="top" maxLength={500} value={reason} onChangeText={setReason} placeholder="Ghi chú về thông tin hồ sơ" placeholderTextColor={color.muted} style={[styles.input, error && styles.inputError, ring]} />
          {error ? <ValidationMessage>{error}</ValidationMessage> : null}
          <AdminText style={styles.muted}>Quyết định được ghi vào nhật ký và thông báo cho người đăng ký.</AdminText>
          <View style={[styles.actions, mobile && styles.mobileActions]}>
            <AdminButton label="Hủy" variant="outline" disabled={busy} onPress={onCancel} style={mobile ? styles.mobileButton : styles.button} />
            <AdminButton label={busy ? 'Đang xử lý…' : decision === 'APPROVE' ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối'} variant={decision === 'REJECT' ? 'danger' : 'primary'} disabled={busy} onPress={onConfirm} style={mobile ? styles.mobileButton : styles.button} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: color.scrim },
  modalScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: space.xl },
  dialog: { width: '100%', maxWidth: 480, padding: space.xl, borderRadius: radius.overlay, backgroundColor: color.surfaceElevated, ...shadow.overlay, gap: 12 },
  title: { color: color.foreground, fontSize: 20, lineHeight: 28 },
  summary: { backgroundColor: color.surfaceSubtle, padding: 12, borderRadius: 9, gap: 6 },
  muted: { color: color.muted, fontSize: 12, lineHeight: 18 },
  input: { ...controlStyles.input, minHeight: 96 },
  inputError: { borderColor: color.danger },
  actions: { flexDirection: 'row', gap: 10 }, mobileActions: { flexDirection: 'column' }, button: { flex: 1 }, mobileButton: { width: '100%' },
});
