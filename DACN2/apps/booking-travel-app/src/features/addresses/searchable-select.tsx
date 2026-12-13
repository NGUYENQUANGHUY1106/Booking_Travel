import { ControlPressable, ValidationMessage, controlStyles } from '@/components/control';
import { color, interaction, radius, space, touchTarget, typography } from '@/theme';
import { useControlFocus } from '@/theme/control-focus';
import { useMemo, useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface Option {
  id: string;
  name: string;
  officialCode?: string | null;
}

interface Props<T extends Option> {
  label: string;
  placeholder: string;
  options: T[];
  value?: T;
  disabled?: boolean;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onChange: (option: T) => void;
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d");
}

export function SearchableSelect<T extends Option>({
  label,
  placeholder,
  options,
  value,
  disabled,
  loading,
  error,
  onRetry,
  onChange,
}: Props<T>) {
  const focus = useControlFocus();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return options.slice(0, 100);
    return options
      .filter((item) =>
        normalize(`${item.name} ${item.officialCode ?? ""}`).includes(term),
      )
      .slice(0, 100);
  }, [options, query]);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <ControlPressable
        accessibilityRole="button"
        accessibilityLabel={label + ": " + (value?.name ?? placeholder)}
        accessibilityState={{ disabled, expanded: expanded && !disabled, busy: loading }}
        aria-expanded={expanded && !disabled}
        disabled={disabled}
        onPress={() => setExpanded((current) => !current)}
        style={[styles.control, disabled && styles.disabled]}
      >
        <Text style={value ? styles.value : styles.placeholder}>
          {value?.name ?? placeholder}
        </Text>
        {loading ? <ActivityIndicator size="small" color={color.primary} /> : <Text style={styles.valueIcon}>⌄</Text>}
      </ControlPressable>
      {expanded && !disabled ? (
        <View style={styles.menu}>
          <TextInput
            accessibilityLabel="Tìm theo tên hoặc mã"
            autoCorrect={false}
            onFocus={focus.onFocus}
            onBlur={focus.onBlur}
            placeholderTextColor={color.muted}
            onChangeText={setQuery}
            placeholder="Tìm theo tên hoặc mã…"
            style={[styles.search, focus.ring]}
            value={query}
          />
          {error ? (
            <ControlPressable accessibilityRole={onRetry ? "button" : undefined} onPress={onRetry} style={styles.option}>
              <ValidationMessage>
                Không tải được dữ liệu. Chạm để thử lại.
              </ValidationMessage>
            </ControlPressable>
          ) : filtered.length === 0 && !loading ? (
            <Text style={styles.empty}>Không có kết quả.</Text>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              {filtered.map((item) => (
                <ControlPressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.id === value?.id }}
                  key={item.id}
                  onPress={() => {
                    onChange(item);
                    setExpanded(false);
                    setQuery("");
                  }}
                  style={[styles.option, item.id === value?.id && styles.selected]}
                >
                  <Text style={styles.optionText}>{item.name}</Text>
                  {item.officialCode ? (
                    <Text style={styles.code}>{item.officialCode}</Text>
                  ) : null}
                </ControlPressable>
              ))}
            </ScrollView>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  label: controlStyles.label,
  control: {
    ...controlStyles.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  disabled: { backgroundColor: interaction.disabled.background, borderColor: color.border },
  value: { ...typography.label, color: color.foreground, fontFamily: typography.family.regular, flex: 1 },
  placeholder: { ...typography.label, color: color.muted, fontFamily: typography.family.regular, flex: 1 },
  valueIcon: { color: color.primary, ...typography.heading },
  menu: { padding: space.sm, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, maxHeight: 280, backgroundColor: color.surfaceElevated },
  search: controlStyles.input,
  option: {
    minHeight: touchTarget.standard,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  selected: { backgroundColor: interaction.selected.background },
  optionText: { color: color.foreground, fontFamily: typography.family.regular, ...typography.label, flexShrink: 1 },
  code: { color: color.muted, fontFamily: typography.family.regular, ...typography.caption },
  empty: { color: color.muted, fontFamily: typography.family.regular, ...typography.label, padding: space.md },
});
