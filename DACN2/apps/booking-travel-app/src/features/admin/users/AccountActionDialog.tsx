import { ValidationMessage, controlStyles } from '@/components/control';
import { useControlFocus } from '@/theme/control-focus';
import { breakpoint, color, radius, semantic, shadow, space, typography } from '@/theme';
import { useRef, useState } from "react";
import { Modal } from '@/components/feedback';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AdminText } from "../dashboard/components";
import { AdminButton } from "../shared/ui";
import type { AccountAction, AdminUserDetail } from "./api";

const ACTION_LABELS: Record<
  AccountAction,
  { title: string; confirm: string; verb: string }
> = {
  LOCK: {
    title: "Xác nhận khóa người dùng",
    confirm: "Xác nhận khóa",
    verb: "khóa",
  },
  UNLOCK: {
    title: "Xác nhận mở khóa người dùng",
    confirm: "Xác nhận mở khóa",
    verb: "mở khóa",
  },
  SUSPEND: {
    title: "Xác nhận đình chỉ người dùng",
    confirm: "Xác nhận đình chỉ",
    verb: "đình chỉ",
  },
  RESTORE: {
    title: "Xác nhận khôi phục người dùng",
    confirm: "Xác nhận khôi phục",
    verb: "khôi phục",
  },
};
const ACCOUNT_STATUS_LABELS = {
  ACTIVE: "Đang hoạt động",
  LOCKED: "Đã khóa",
  SUSPENDED: "Đã đình chỉ",
  PENDING_VERIFICATION: "Chưa xác minh",
  DISABLED: "Vô hiệu hóa",
} as const;

export function AccountActionDialog({
  action,
  user,
  onCancel,
  onConfirm,
}: {
  action: AccountAction;
  user: AdminUserDetail;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { ring, ...focusHandlers } = useControlFocus();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pending = useRef(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const details = ACTION_LABELS[action];
  const dangerous = action === "LOCK" || action === "SUSPEND";
  const cancel = () => {
    if (!pending.current) onCancel();
  };
  const submit = async () => {
    if (pending.current) return;
    const normalizedReason = reason.trim();
    if (!normalizedReason) {
      setError(`Vui lòng nhập lý do ${details.verb} tài khoản.`);
      return;
    }
    if (normalizedReason.length > 500) {
      setError("Lý do không được vượt quá 500 ký tự.");
      return;
    }

    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(normalizedReason);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Không thể cập nhật tài khoản. Vui lòng thử lại.",
      );
      pending.current = false;
      setBusy(false);
      return;
    }
    pending.current = false;
    setBusy(false);
    onCancel();
  };

  return (
    <Modal accessibilityLabel={details.title}
      animationType="fade"
      transparent
      statusBarTranslucent
      visible
      onRequestClose={cancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.wrap,
            {
              paddingTop: Math.max(20, insets.top + 12),
              paddingBottom: Math.max(20, insets.bottom + 12),
            },
          ]}
        >
          <View accessibilityViewIsModal style={[styles.dialog, width < breakpoint.tablet && styles.dialogMobile]}>
            <AdminText weight="bold" style={styles.title}>
              {details.title}
            </AdminText>
            <AdminText style={styles.subtitle}>
              Quyết định của Admin · cần bằng chứng, lý do và audit
            </AdminText>
            <View style={styles.section}>
              <AdminText accessibilityRole="header" weight="semibold">Đối tượng</AdminText>
              <AdminText weight="semibold">
                {user.fullName} · {user.email ?? user.phone ?? user.id}
              </AdminText>
              <AdminText style={styles.muted}>
                {user.role === "USER" ? "Khách hàng" : "Chủ khách sạn"} ·{" "}
                {ACCOUNT_STATUS_LABELS[user.status]}
              </AdminText>
            </View>
            <View style={styles.section}>
              <AdminText accessibilityRole="header" weight="semibold">Bằng chứng cần kiểm tra</AdminText>
              <AdminText style={styles.muted}>
                Kiểm tra lịch sử báo cáo và bằng chứng trước khi quyết định.
              </AdminText>
              <AdminText style={styles.muted}>
                Chưa có báo cáo liên kết trong API quản lý người dùng.
              </AdminText>
            </View>
            <View style={styles.section}>
              <AdminText accessibilityRole="header" weight="semibold">Lý do quyết định</AdminText>
              <TextInput {...focusHandlers}
                accessibilityLabel="Lý do quyết định"
                multiline
                maxLength={500}
                onChangeText={setReason}
                placeholder="Ghi rõ lý do và bằng chứng đã đối chiếu"
                placeholderTextColor={color.muted}
                style={[styles.reason, error && styles.inputError, ring]}
                textAlignVertical="top"
                value={reason}
              />
              <AdminText style={styles.muted}>
                {reason.length}/500 ký tự
              </AdminText>
              {error ? (
                <ValidationMessage>{error}</ValidationMessage>
              ) : null}
            </View>
            <AdminText style={styles.muted}>
              Nhật ký lưu người thao tác, thời gian, đối tượng và lý do quyết định.
            </AdminText>
            {dangerous ? (
              <AdminText style={styles.warning}>
                Tài khoản sẽ mất quyền đăng nhập và các phiên hiện tại sẽ bị thu
                hồi.
              </AdminText>
            ) : null}
            <View style={[styles.actions, width < breakpoint.tablet && styles.actionsMobile]}>
              <AdminButton
                label="Hủy"
                variant="outline"
                disabled={busy}
                onPress={cancel}
                style={styles.actionButton}
              />
              <AdminButton
                label={busy ? "Đang xử lý..." : details.confirm}
                variant={dangerous ? "danger" : "primary"}
                disabled={busy}
                onPress={() => void submit()}
                style={styles.actionButton}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: color.scrim },
  wrap: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  dialog: {
    width: "100%",
    maxWidth: 520,
    borderRadius: radius.overlay,
    backgroundColor: color.surfaceElevated, ...shadow.overlay,
    padding: space.xl,
    gap: 12,
  },
  dialogMobile: { padding: space.lg },
  section: { gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.border },
  title: { fontSize: 24, lineHeight: 32, color: color.foreground },
  subtitle: { fontSize: 12, lineHeight: 18, color: color.muted },
  muted: { fontSize: 13, lineHeight: 20, color: color.muted },
  reason: { ...controlStyles.input, minHeight: 92 },
  inputError: { borderColor: color.danger },
  warning: { ...typography.caption, color: color.warning, backgroundColor: semantic.warning.surface, borderRadius: radius.md, padding: space.md },
  actions: { flexDirection: "row", gap: 8 },
  actionsMobile: { flexDirection: "column" },
  actionButton: { flex: 1, minHeight: 44 },
});
