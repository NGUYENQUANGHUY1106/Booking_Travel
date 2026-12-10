import { color } from '@/theme';
import { Pressable, StyleSheet } from 'react-native';

import { useTravelerStore } from './store';
import { colors } from './theme';
import { Button, T, go } from './ui';

export function HotelComparisonToggle({ hotelId }: { hotelId: string }) {
  const ids = useTravelerStore((state) => state.compare);
  const toggle = useTravelerStore((state) => state.toggleCompare);
  const selected = ids.includes(hotelId);
  const disabled = !selected && ids.length >= 4;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={() => toggle(hotelId)}
      style={[styles.toggle, selected && styles.selected, disabled && styles.disabled]}
    >
      <T weight="semibold" style={{ color: colors.primary }}>
        {selected ? '✓ Đã chọn so sánh' : disabled ? 'Đã đủ 4 khách sạn' : '+ So sánh'}
      </T>
    </Pressable>
  );
}

export function HotelComparisonShortcut() {
  const count = useTravelerStore((state) => state.compare.length);
  if (!count) return null;
  return <Button label={`So sánh khách sạn (${count}/4)`} onPress={() => go('compare')} secondary compact />;
}

const styles = StyleSheet.create({
  toggle: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  selected: { backgroundColor: color.primarySoft },
  disabled: { opacity: 0.55 },
});
