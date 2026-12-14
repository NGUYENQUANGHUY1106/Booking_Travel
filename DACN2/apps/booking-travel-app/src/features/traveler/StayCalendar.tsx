import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ControlPressable } from '@/components/control';
import { color, radius, space, touchTarget, typography } from '@/theme';
import { T } from './ui';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

type Props = {
  initialDate: string;
  checkIn: string;
  checkOut: string;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  onSelect: (date: string) => void;
};

export function StayCalendar({ initialDate, checkIn, checkOut, minDate, maxDate, disabled, onSelect }: Props) {
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(year, monthNumber, 0).getDate();
  const leading = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;

  function moveMonth(offset: number) {
    const next = new Date(year, monthNumber - 1 + offset, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }

  return <View style={styles.calendar}>
    <View style={styles.header}>
      <ControlPressable accessibilityLabel="Tháng trước" disabled={disabled || (!!minDate && month <= minDate.slice(0, 7))}
        onPress={() => moveMonth(-1)} style={styles.monthButton}>
        <T style={styles.chevron}>‹</T>
      </ControlPressable>
      <T accessibilityLiveRegion="polite" weight="semibold">Tháng {monthNumber} / {year}</T>
      <ControlPressable accessibilityLabel="Tháng sau" disabled={disabled || (!!maxDate && month >= maxDate.slice(0, 7))}
        onPress={() => moveMonth(1)} style={[styles.monthButton, styles.nextMonth]}>
        <T style={styles.chevron}>›</T>
      </ControlPressable>
    </View>
    <View style={styles.grid}>
      {weekdays.map((label) => <View key={label} style={styles.weekday}><T style={styles.muted}>{label}</T></View>)}
      {Array.from({ length: leading }, (_, index) => <View key={`empty-${index}`} style={styles.day} />)}
      {Array.from({ length: days }, (_, index) => {
        const day = index + 1;
        const date = `${month}-${String(day).padStart(2, '0')}`;
        const unavailable = !!disabled || (!!minDate && date < minDate) || (!!maxDate && date > maxDate);
        const selected = date === checkIn || date === checkOut;
        const inRange = !!checkIn && !!checkOut && date > checkIn && date < checkOut;

        return <ControlPressable key={date} accessibilityLabel={`Ngày ${day}/${monthNumber}/${year}`}
          accessibilityState={{ selected }} disabled={unavailable} onPress={() => onSelect(date)}
          style={[styles.day, inRange && styles.inRange, selected && styles.selectedDay]}>
          <T weight={selected ? 'bold' : 'medium'} style={selected ? styles.selectedText : unavailable ? styles.muted : undefined}>{day}</T>
        </ControlPressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  calendar: { gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { minWidth: touchTarget.standard, minHeight: touchTarget.standard, justifyContent: 'center' },
  nextMonth: { alignItems: 'flex-end' },
  chevron: { ...typography.title },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, minHeight: space.xl, alignItems: 'center' },
  day: { width: `${100 / 7}%`, minHeight: touchTarget.standard, alignItems: 'center', justifyContent: 'center' },
  inRange: { backgroundColor: color.primarySoft },
  selectedDay: { borderRadius: radius.md, backgroundColor: color.primary },
  selectedText: { color: color.primaryForeground },
  muted: { ...typography.caption, color: color.muted },
});
