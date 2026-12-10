import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SearchableSelect } from "@/features/addresses/searchable-select";
import { AdminButton, AdminCard, AdminDecisionDialog, AdminInput, AdminSkeleton } from '@/features/admin/shared/ui';
import { FieldCard, InfoCard, OwnerButton } from '@/features/hotel-owner/components';
import { Button, Card, Chip, Field, T } from '@/features/traveler/ui';
import { breakpoint, chart, color, radius, risk, semantic, space, typography } from '@/theme';

export default function DesignSystemRoute() {
  return __DEV__ ? <DesignSystemShowcase /> : <Redirect href="/" />;
}

const DESTINATIONS = [
  { id: 'hoi-an', name: 'Hội An', officialCode: 'HA' },
  { id: 'da-nang', name: 'Đà Nẵng', officialCode: 'DN' },
];

function DesignSystemShowcase() {
  const { width } = useWindowDimensions();
  const showColumns = width >= breakpoint.desktop;
  const [selected, setSelected] = useState(false);
  const [destination, setDestination] = useState('');
  const [room, setRoom] = useState('');
  const [filter, setFilter] = useState('');
  const [region, setRegion] = useState<(typeof DESTINATIONS)[number]>();
  const [dialog, setDialog] = useState(false);
  const [decision, setDecision] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.title}>Booking Travel Design System</Text>
        <Text style={styles.body}>Bản xem thử dành cho phát triển. Bạn có thể nhập liệu và dùng phím Tab để kiểm tra focus.</Text>
        <View style={[styles.examples, showColumns && styles.columns]}>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <Card>
              <T accessibilityRole="header" weight="bold" style={styles.heading}>Customer</T>
              <Field label="Điểm đến" value={destination} onChangeText={setDestination} placeholder="Hội An, Quảng Nam" error={submitted && !destination.trim() ? 'Nhập điểm đến để tiếp tục.' : undefined} />
              <Chip label="Gần biển" selected={selected} onPress={() => setSelected(!selected)} />
              <Button label="Kiểm tra trường" onPress={() => setSubmitted(true)} />
              <Button label="Đặt lại" secondary onPress={() => { setDestination(''); setSubmitted(false); }} />
            </Card>
          </View>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <InfoCard>
              <T accessibilityRole="header" weight="bold" style={styles.heading}>Partner</T>
              <FieldCard label="Tên hạng phòng" value={room} onChangeText={setRoom} hint="" />
              <OwnerButton label="Xóa nội dung mẫu" danger disabled={!room} onPress={() => setRoom('')} />
            </InfoCard>
          </View>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <AdminCard title="Admin">
              <AdminInput label="Lọc theo tên" value={filter} onChangeText={setFilter} />
              <AdminButton label="Xóa bộ lọc" variant="outline" disabled={!filter} onPress={() => setFilter('')} />
            </AdminCard>
          </View>
        </View>
        <View style={[styles.examples, showColumns && styles.columns]}>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <Card>
              <T accessibilityRole="header" weight="bold" style={styles.heading}>Tìm và chọn</T>
              <SearchableSelect label="Địa phương" placeholder="Chọn địa phương" options={DESTINATIONS} value={region} onChange={setRegion} />
            </Card>
          </View>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <AdminCard title="Hộp thoại xác nhận">
              <AdminButton label="Mở xác nhận mẫu" variant="outline" onPress={() => setDialog(true)} />
              {decision ? <T accessibilityLiveRegion="polite">Lý do đã nhập · {decision}</T> : null}
            </AdminCard>
          </View>
          <View style={[styles.column, showColumns && styles.columnWide]}>
            <AdminCard title="Trạng thái đang tải">
              <View style={styles.skeletonPreview}><AdminSkeleton /></View>
            </AdminCard>
          </View>
        </View>
        <AdminDecisionDialog
          visible={dialog}
          title="Xác nhận quyết định mẫu"
          target="Hồ sơ mẫu"
          evidence="Kiểm tra thông tin trước khi xác nhận"
          reasonRequired
          confirmLabel="Xác nhận mẫu"
          onCancel={() => setDialog(false)}
          onConfirm={(reason) => { setDecision(reason); setDialog(false); }}
        />
        <Text accessibilityRole="header" style={styles.heading}>Trạng thái và mức rủi ro</Text>
        <View style={styles.swatches}>
          {([
            ['Thành công', semantic.success], ['Thông tin', semantic.info],
            ['Cần chú ý', semantic.warning], ['Lỗi', semantic.danger], ['AI', semantic.ai],
            ['Thấp', risk.low], ['Trung bình', risk.medium], ['Cao', risk.high], ['Nghiêm trọng', risk.critical],
          ] as const).map(([label, tone]) => (
            <Text key={label} style={[styles.swatch, { backgroundColor: tone.surface, color: tone.text }]}>{label}</Text>
          ))}
        </View>
        <Text accessibilityRole="header" style={styles.heading}>Màu chuỗi dữ liệu</Text>
        <View style={styles.swatches}>
          {chart.series.map((seriesColor, index) => (
            <Text key={seriesColor} style={[styles.swatch, { backgroundColor: seriesColor, color: color.primaryForeground }]}>Chuỗi {index + 1}</Text>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.background },
  content: { width: '100%', maxWidth: breakpoint.wide, alignSelf: 'center', padding: space.xxl, gap: space.lg },
  title: { ...typography.hero, fontFamily: typography.family.display, color: color.primary },
  body: { ...typography.body, fontFamily: typography.family.regular, color: color.muted },
  heading: { ...typography.heading, fontFamily: typography.family.semibold, color: color.foreground },
  examples: { gap: space.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { minWidth: 0 },
  columnWide: { flex: 1 },
  skeletonPreview: { maxHeight: 128, overflow: 'hidden' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { ...typography.label, padding: space.sm, borderRadius: radius.md, fontFamily: typography.family.medium },
});
