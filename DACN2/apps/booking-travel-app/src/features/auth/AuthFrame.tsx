import { ControlPressable } from '@/components/control';
import { breakpoint, color, interaction, radius, space, touchTarget, typography } from '@/theme';
import type { PropsWithChildren } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const COASTAL_PHOTO = require('../traveler/assets/a83c5.png');

export function AuthFrame({ title, description, photo = false, children }: PropsWithChildren<{
  title: string;
  description?: string;
  photo?: boolean;
}>) {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= breakpoint.desktop;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, desktop && styles.scrollDesktop]}>
          <View style={[styles.content, desktop && photo && styles.split]}>
            {desktop && photo ? (
              <View style={styles.photoFrame}>
                <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" source={COASTAL_PHOTO} style={styles.photo} />
              </View>
            ) : null}
            <View style={[styles.panel, desktop && photo && styles.panelDesktop]}>
              <View style={styles.heading}>
                <Text style={styles.brand}>Booking Travel</Text>
                <Text accessibilityRole="header" style={styles.title}>{title}</Text>
                {description ? <Text style={styles.description}>{description}</Text> : null}
              </View>
              {children}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthAction({ label, onPress, pressed, disabled = false }: {
  label: string;
  onPress: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <ControlPressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      {...(Platform.OS === 'web' && pressed !== undefined ? { 'aria-pressed': pressed } : {})}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed: active }) => [styles.action, active && styles.actionPressed]}
    >
      <Text style={[styles.actionText, disabled && styles.actionDisabled]}>{label}</Text>
    </ControlPressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.background },
  fill: { flex: 1 },
  scroll: { flexGrow: 1, padding: space.lg },
  scrollDesktop: { padding: space.xxl },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', marginVertical: 'auto' },
  split: { maxWidth: 1024, flexDirection: 'row', alignItems: 'stretch', gap: space.lg },
  photoFrame: { flex: 1, minWidth: 0, minHeight: 420, borderRadius: radius.xl, overflow: 'hidden' },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  panelDesktop: { width: 424, flexShrink: 0, padding: space.xxl },
  panel: { minWidth: 0, padding: space.xl, gap: space.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.xl },
  heading: { gap: space.sm, marginBottom: space.xs },
  brand: { ...typography.heading, fontFamily: typography.family.display, color: color.primary, alignSelf: 'flex-start', borderBottomWidth: 2, borderBottomColor: color.accent, paddingBottom: space.xs },
  title: { ...typography.editorial, fontFamily: typography.family.semibold, color: color.foreground },
  description: { ...typography.label, fontFamily: typography.family.regular, color: color.muted },
  action: { alignSelf: 'flex-start', minHeight: touchTarget.standard, justifyContent: 'center', paddingHorizontal: space.sm, borderRadius: radius.md },
  actionPressed: { backgroundColor: interaction.hover },
  actionText: { ...typography.label, fontFamily: typography.family.semibold, color: color.primary, textDecorationLine: 'underline' },
  actionDisabled: { color: color.muted },
});
