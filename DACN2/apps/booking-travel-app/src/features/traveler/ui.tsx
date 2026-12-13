import { Breadcrumb } from '@/components/layout-navigation';
import { ControlPressable, ValidationMessage, controlStyles } from '@/components/control';
import { Asset } from 'expo-asset';
import { router, usePathname, type Href } from 'expo-router';
import { useId, type PropsWithChildren, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, type TextProps, type ViewStyle, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgUri } from 'react-native-svg';

import { breakpoint, color, interaction, radius, shadow, space, touchTarget, typography } from '@/theme';
import { useControlFocus, useControlHover } from '@/theme/control-focus';
import { useTravelerLanguage } from './display-preferences';
import { currency, type Hotel } from './data';
import { useTravelerStore } from './store';
import { colors, font } from './theme';

const TAB_ICONS = {
  home: { active: require('./assets/14120.svg'), inactive: require('./assets/38de7.svg') },
  search: { active: require('./assets/0823a.svg'), inactive: require('./assets/261ed.svg') },
  bookings: { active: require('./assets/5c9f6.svg'), inactive: require('./assets/5c9f6.svg') },
  messages: { active: require('./assets/d3906.svg'), inactive: require('./assets/d3906.svg') },
  profile: { active: require('./assets/a201f.svg'), inactive: require('./assets/6f688.svg') },
} as const;

const MAX_CONTENT_WIDTH = 520;

export function TravelerTabIcon({ name, focused }: { name: keyof typeof TAB_ICONS; focused: boolean }) {
  const uri = Asset.fromModule(TAB_ICONS[name][focused ? 'active' : 'inactive']).uri;
  return <View style={{ opacity: focused ? 1 : 0.85 }}><SvgUri height={20} uri={uri} width={20} /></View>;
}

export function FigmaIcon({ source, size = 20 }: { source: number; size?: number }) {
  return <SvgUri height={size} uri={Asset.fromModule(source).uri} width={size} />;
}

export function T({ children, style, weight = 'regular', localized = false, ...props }: TextProps & { weight?: keyof typeof font; localized?: boolean }) {
  const t = useTravelerLanguage();
  return <Text {...props} style={[{ color: colors.ink, fontFamily: font[weight] }, style]}>{localized && typeof children === 'string' ? t(children) : children}</Text>;
}

export function go(id: string, params?: Record<string, string>) {
  router.push({ pathname: '/user/screen/[id]', params: { id, ...params } } as Href);
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/user' as Href);
}

export function TravelerScaffold({ title, children, footer, back = false, scroll = true, background = colors.background, headerRight, wide = false, editorial = false }: PropsWithChildren<{ title?: string; footer?: ReactNode; back?: boolean; scroll?: boolean; background?: string; headerRight?: ReactNode; wide?: boolean; editorial?: boolean }>) {
  const t = useTravelerLanguage();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const desktop = Platform.OS === 'web' && width >= breakpoint.desktop && pathname.startsWith('/user');
  const editorialPage = editorial && pathname.startsWith('/user');
  const pageWidth = desktop && (wide ? styles.discoveryWidth : styles.readingWidth);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safe, { backgroundColor: background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        {title ? <View style={styles.headerSurface}>
          <View style={[styles.header, pageWidth, editorialPage && styles.editorialHeader]}>
          {back ? <ControlPressable accessibilityRole="button" accessibilityLabel={t("Quay lại")} onPress={goBack} style={styles.back}><T style={styles.backText}>‹</T></ControlPressable> : null}
          <View style={styles.headerCopy}>
            {desktop && back ? <Breadcrumb label={t("Trang chủ")} href="/user" /> : null}
            <T accessibilityRole="header" weight="semibold" style={[styles.headerTitle, editorialPage && styles.editorialTitle]}>{t(title)}</T>
          </View>
          {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
          </View>
        </View> : null}
        {scroll ? <ScrollView contentContainerStyle={[styles.content, pageWidth, editorialPage && styles.editorialContent]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView> : <View style={[styles.content, styles.flex, pageWidth, editorialPage && styles.editorialContent]}>{children}</View>}
        {footer ? <View style={styles.footerSurface}><View style={[styles.footer, pageWidth]}>{footer}</View></View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Button({ label, onPress, secondary = false, violet = false, disabled = false, compact = false }: { label: string; onPress: () => void; secondary?: boolean; violet?: boolean; disabled?: boolean; compact?: boolean }) {
  const { hovered, hoverHandlers } = useControlHover();
  const t = useTravelerLanguage();
  return <ControlPressable {...hoverHandlers} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, compact && styles.buttonCompact, secondary ? styles.buttonSecondary : violet ? styles.buttonViolet : styles.buttonPrimary, hovered && !disabled && (secondary ? styles.hoverSurface : !violet && styles.primaryHover), pressed && styles.pressed, disabled && styles.disabled]}>
    <T weight="semibold" style={[styles.buttonLabel, secondary && styles.secondaryLabel, disabled && styles.disabledLabel]}>{t(label)}</T>
  </ControlPressable>;
}

export function Card({ children, style, onPress }: PropsWithChildren<{ style?: ViewStyle; onPress?: () => void }>) {
  if (onPress) return <ControlPressable accessibilityRole="button" onPress={onPress} style={[styles.card, style]}>{children}</ControlPressable>;
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress, small = false }: { label: string; selected?: boolean; onPress: () => void; small?: boolean }) {
  const { hovered, hoverHandlers } = useControlHover();
  const t = useTravelerLanguage();
  return <ControlPressable {...hoverHandlers} accessibilityRole="button" accessibilityState={{ selected }} {...(Platform.OS === 'web' ? { 'aria-pressed': Boolean(selected) } : {})} onPress={onPress} style={[styles.chip, small && styles.chipSmall, hovered && styles.hoverSurface, selected && styles.chipSelected]}><T weight="semibold" style={[styles.chipText, selected && { color: colors.primaryDark }]}>{t(label)}</T></ControlPressable>;
}

export function Field({ label, multiline, error, style, onFocus, onBlur, ...inputProps }: TextInputProps & { label: string; error?: string }) {
  const errorId = useId();
  const focus = useControlFocus();
  const t = useTravelerLanguage();
  return <View style={styles.fieldWrap}>
    <T weight="semibold" style={styles.fieldLabel}>{t(label)}</T>
    <TextInput aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} {...inputProps} onFocus={(event) => { focus.onFocus(); onFocus?.(event); }} onBlur={(event) => { focus.onBlur(); onBlur?.(event); }} placeholder={inputProps.placeholder ? t(inputProps.placeholder) : undefined} accessibilityLabel={t(label)} autoCapitalize={inputProps.autoCapitalize ?? 'none'} multiline={multiline} placeholderTextColor={colors.muted} style={[styles.input, multiline && { height: 96, textAlignVertical: 'top' }, error && { borderColor: color.danger }, style, focus.ring]} />
    {error ? <ValidationMessage nativeID={errorId}>{error}</ValidationMessage> : null}
  </View>;
}

export function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const t = useTravelerLanguage();
  return <View style={styles.sectionRow}><T weight="semibold" style={styles.sectionTitle}>{t(title)}</T>{action ? onPress ? <ControlPressable accessibilityRole="button" onPress={onPress} style={styles.sectionControl}><T weight="semibold" style={styles.sectionAction}>{t(action)}</T></ControlPressable> : <T weight="semibold" style={styles.sectionAction}>{t(action)}</T> : null}</View>;
}

export function HotelCard({ hotel, compact = false, showActions = false }: { hotel: Hotel; compact?: boolean; showActions?: boolean }) {
  const favorites = useTravelerStore((state) => state.favorites);
  const compare = useTravelerStore((state) => state.compare);
  const setSearch = useTravelerStore((state) => state.setSearch);
  const toggleFavorite = useTravelerStore((state) => state.toggleFavorite);
  const toggleCompare = useTravelerStore((state) => state.toggleCompare);
  const open = () => { setSearch({ destination: hotel.destination }); go('results'); };
  return <View style={styles.hotelCard}>
    <Pressable onPress={open}>
      <Image accessibilityLabel={`Ảnh ${hotel.name}`} source={hotel.image} style={[styles.hotelImage, compact && styles.hotelImageCompact]} />
      <View style={styles.hotelDetails}>
        <T weight="semibold" style={styles.hotelName}>{hotel.name}</T>
        <T style={styles.hotelMeta}>{hotel.address} · {hotel.destination} · {hotel.distance}</T>
        <T weight="semibold" style={styles.hotelRating}>★ {hotel.rating}/10 · {new Intl.NumberFormat('vi-VN').format(hotel.reviews)} đánh giá · {hotel.amenities[0]}</T>
        <T weight="bold" style={styles.hotelPrice}>Từ {currency(hotel.price)} / đêm</T>
        <T style={styles.hotelOffer}>Gợi ý minh họa · Xem chỗ ở đang mở bán</T>
      </View>
    </Pressable>
    {showActions ? <View style={styles.hotelActions}>
      <Chip label={favorites.includes(hotel.id) ? '♥ Đã lưu' : '♡ Yêu thích'} selected={favorites.includes(hotel.id)} onPress={() => toggleFavorite(hotel.id)} small />
      <Chip label={compare.includes(hotel.id) ? '✓ So sánh' : 'So sánh'} selected={compare.includes(hotel.id)} onPress={() => toggleCompare(hotel.id)} small />
    </View> : null}
  </View>;
}

export function EmptyState({ title, detail, action, onPress }: { title: string; detail: string; action?: string; onPress?: () => void }) {
  const t = useTravelerLanguage();
  return <View style={styles.empty}><T weight="semibold" style={styles.emptyTitle}>{t(title)}</T><T style={styles.emptyDetail}>{t(detail)}</T>{action && onPress ? <Button label={action} onPress={onPress} /> : null}</View>;
}

export function Row({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) {
  const t = useTravelerLanguage();
  const content = <><T style={styles.rowLabel}>{t(label)}</T><T weight="medium" style={styles.rowValue}>{value ?? '›'}</T></>;
  return onPress ? <ControlPressable accessibilityRole="button" onPress={onPress} style={styles.row}>{content}</ControlPressable> : <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, safe: { flex: 1 },
  readingWidth: { maxWidth: 760 }, discoveryWidth: { maxWidth: 1120 },
  headerSurface: { backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border },
  footerSurface: { backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.border },
  headerCopy: { flex: 1, minWidth: 0 },
  header: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', minHeight: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white },
  headerTitle: typography.heading,
  editorialHeader: { paddingVertical: space.md },
  editorialTitle: { ...typography.title, fontFamily: typography.family.display, color: color.primary },
  editorialContent: { paddingTop: space.xl, gap: space.lg },
  back: { width: touchTarget.standard, minHeight: touchTarget.standard, justifyContent: 'center', marginRight: space.xs }, backText: { fontSize: 32, lineHeight: 34 }, headerRight: { marginLeft: 8 },
  content: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', padding: 16, paddingBottom: 28, gap: 16 },
  footer: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', backgroundColor: colors.white, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  button: { minHeight: space.page, borderRadius: radius.lg, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  buttonCompact: { minHeight: touchTarget.compact }, buttonPrimary: { backgroundColor: colors.primary }, buttonViolet: { backgroundColor: colors.violet }, buttonSecondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: color.borderControl },
  hoverSurface: { backgroundColor: interaction.hover }, primaryHover: { backgroundColor: color.primaryHover },
  pressed: { opacity: interaction.pressedOpacity }, disabled: { backgroundColor: interaction.disabled.background },
  secondaryLabel: { color: color.primary }, disabledLabel: { color: interaction.disabled.foreground },
  buttonLabel: { color: colors.white, fontSize: 16, lineHeight: 20, textAlign: 'center' },
  card: { backgroundColor: color.surface, borderRadius: radius.xl, padding: space.lg, gap: space.sm },
  chip: { minHeight: touchTarget.compact, paddingHorizontal: space.md, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.md, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  chipSmall: { minHeight: 32 }, chipSelected: { backgroundColor: interaction.selected.background, borderColor: interaction.selected.border }, chipText: { fontSize: 13, lineHeight: 18 },
  fieldWrap: { gap: 8, marginBottom: 4 }, fieldLabel: { ...typography.label, color: color.foreground },
  input: controlStyles.input,
  sectionControl: { justifyContent: 'center', minHeight: touchTarget.compact, paddingHorizontal: space.xs },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { flexShrink: 1, minWidth: 0, fontSize: 20, lineHeight: 28, color: colors.navy }, sectionAction: { color: colors.primaryDark, fontSize: 13 },
  hotelCard: { width: '100%', alignSelf: 'stretch', backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden', ...shadow.raised },
  hotelImage: { width: '100%', aspectRatio: 340 / 228, borderRadius: radius.lg }, hotelImageCompact: { height: 180, aspectRatio: undefined }, hotelDetails: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 6 },
  hotelName: { fontSize: 18, lineHeight: 26 }, hotelMeta: { color: colors.gray, fontSize: 13, lineHeight: 18 }, hotelRating: { color: color.secondary, fontSize: 14, lineHeight: 20 },
  hotelPrice: { color: colors.primaryDark, fontSize: 18, lineHeight: 24 }, hotelOffer: { color: colors.orange, fontSize: 12, lineHeight: 18 },
  hotelActions: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  empty: { backgroundColor: color.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: color.border, padding: space.xxl, alignItems: 'center', gap: 12 }, emptyTitle: { ...typography.heading, textAlign: 'center' }, emptyDetail: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  row: { minHeight: 52, paddingHorizontal: 14, paddingVertical: space.sm, gap: space.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, rowLabel: { flex: 1, minWidth: 0, fontSize: 14 }, rowValue: { maxWidth: "50%", flexShrink: 1, fontSize: 14, color: colors.muted, textAlign: "right" },
});
