import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ControlPressable } from './control';
import { color, radius, shadow, space, touchTarget, typography } from '@/theme';

type NavigationItem = { label: string; href: Href };

export function NavigationMenu({ label, items }: { label: string; items: readonly NavigationItem[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <ControlPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(true)} style={styles.trigger}>
        <Text style={styles.label}>{label} <Text aria-hidden>⌄</Text></Text>
      </ControlPressable>
      <Modal visible={open} transparent onRequestClose={close} animationType="none">
        <View style={styles.overlay}>
          <Pressable accessible={false} focusable={false} onPress={close} style={StyleSheet.absoluteFill} />
          <View accessibilityViewIsModal style={styles.panel}>
            <ControlPressable accessibilityRole="button" onPress={close} style={styles.item}>
              <Text style={styles.label}>Đóng</Text>
            </ControlPressable>
            {items.map((item) => (
              <Link key={item.label} href={item.href} asChild onPress={close}>
                <ControlPressable accessibilityRole="link" style={styles.item}>
                  <Text style={styles.label}>{item.label}</Text>
                </ControlPressable>
              </Link>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

export function Breadcrumb({ label, href }: NavigationItem) {
  return (
    <Link href={href} asChild>
      <ControlPressable accessibilityRole="link" style={styles.crumb}>
        <Text style={styles.crumbLabel}>{label} <Text aria-hidden>›</Text></Text>
      </ControlPressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: touchTarget.standard, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: color.borderControl },
  label: { ...typography.label, fontFamily: typography.family.medium, color: color.primary },
  overlay: { flex: 1, alignItems: 'flex-end', backgroundColor: color.scrim, paddingTop: 72, paddingHorizontal: space.xxl },
  panel: { width: 248, maxWidth: '100%', padding: space.sm, gap: space.xs, borderRadius: radius.lg, backgroundColor: color.surfaceElevated, ...shadow.overlay },
  item: { minHeight: touchTarget.standard, paddingHorizontal: space.md, justifyContent: 'center', borderRadius: radius.md },
  crumb: { minHeight: 32, alignSelf: 'flex-start', justifyContent: 'center' },
  crumbLabel: { ...typography.caption, color: color.muted, fontFamily: typography.family.medium },
});
