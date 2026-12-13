import { useState } from 'react';
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { controlStyles } from '@/components/control';
import { useControlFocus } from '@/theme/control-focus';
import { color, radius, semantic, space, typography } from '@/theme';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import { useTravelerStore } from '../../traveler/store';
import { InfoCard, OwnerButton, OwnerDataRow, OwnerScaffold, SectionTitle } from '../components';
import { ownerColors } from '../styles/tokens';

type Hotel = { id: string; name: string };
type Setup = {
  hotelId: string; enabled: boolean; mode: 'AUTO_APPROVED_FACTS'; available: boolean;
  reason: string | null; sourceVersion: number | null;
  officialInformation: Record<string, string> | null;
};
type Preview = { status: 'DRAFT' | 'HANDOFF'; answer?: string; reason?: string; sourceRefs?: { sourceType: string; version: number }[] };
const fieldLabels: Record<string, string> = {
  name: 'Tên khách sạn',
  checkInTime: 'Giờ nhận phòng',
  checkOutTime: 'Giờ trả phòng',
  amenities: 'Tiện nghi',
  roomTypes: 'Các hạng phòng',
  address: 'Địa chỉ',
  contact: 'Liên hệ',
  cancellationPolicy: 'Chính sách hủy',
  houseRules: 'Nội quy lưu trú',
};

export function OwnerAiSupportScreen({ initialHotelId }: { initialHotelId?: string }) {
  const session = useTravelerStore((state) => state.session);
  const ownerId = session?.mode === 'api' && session.role === 'HOTEL_OWNER' ? session.userId : undefined;
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState(initialHotelId);
  const [question, setQuestion] = useState('Mấy giờ nhận phòng?');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hotels = useQuery({ queryKey: ['owner-ai-hotels', ownerId], queryFn: async () => (await apiClient.get<Hotel[]>('/owner/hotels')).data, enabled: !!ownerId });
  const hotelId = selected ?? (hotels.data?.length === 1 ? hotels.data[0].id : undefined);
  const setup = useQuery({ queryKey: ['owner-ai-setup', ownerId, hotelId], queryFn: async () => (await apiClient.get<Setup>(`/owner/hotels/${hotelId}/ai-support`)).data, enabled: !!ownerId && !!hotelId });

  const toggle = async () => {
    if (!hotelId || !setup.data) return;
    setBusy(true); setError('');
    try {
      await apiClient.patch(`/owner/hotels/${hotelId}/ai-support`, { enabled: !setup.data.enabled });
      await queryClient.invalidateQueries({ queryKey: ['owner-ai-setup', ownerId, hotelId] });
    } catch { setError('Không lưu được thiết lập. Kiểm tra trạng thái khách sạn và thử lại.'); }
    finally { setBusy(false); }
  };
  const { ring, ...questionFocus } = useControlFocus();
  const tryQuestion = async () => {
    if (!hotelId || !question.trim()) return;
    setBusy(true); setError(''); setPreview(null);
    try { setPreview((await apiClient.post<Preview>(`/owner/hotels/${hotelId}/ai-support/preview`, { question: question.trim() })).data); }
    catch { setError('Không xem trước được câu trả lời.'); }
    finally { setBusy(false); }
  };

  return <OwnerScaffold title="Thiết lập hỗ trợ AI">
    {!ownerId ? <InfoCard><Text style={styles.muted}>Hãy đăng nhập với tài khoản Chủ khách sạn.</Text></InfoCard> : null}
    {(hotels.isPending || (!!hotelId && setup.isPending)) ? <ActivityIndicator color={ownerColors.primary} /> : null}
    {hotels.isError || setup.isError ? <InfoCard><Text accessibilityRole="alert" style={styles.error}>Không tải được cấu hình trợ lý.</Text><OwnerButton secondary label="Thử lại" onPress={() => { void hotels.refetch(); if (hotelId) void setup.refetch(); }} /></InfoCard> : null}
    {hotels.data?.length === 0 ? <InfoCard><Text style={styles.muted}>Bạn chưa có khách sạn để thiết lập trợ lý AI.</Text></InfoCard> : null}
    {hotels.data?.map((hotel) => <OwnerButton key={hotel.id} label={`${hotel.name}${hotel.id === hotelId ? ' ✓' : ''}`} secondary={hotel.id !== hotelId} onPress={() => { setSelected(hotel.id); setPreview(null); }} />)}
    {setup.data ? <>
      <InfoCard>
        <SectionTitle>Trạng thái trợ lý</SectionTitle><Text style={styles.label}>{setup.data.available ? (setup.data.enabled ? 'Đang bật' : 'Bản nháp') : 'Chưa khả dụng'}</Text>
        <Text style={styles.muted}>{setup.data.reason ?? 'Trợ lý tự gửi câu trả lời có dữ kiện rõ trong hồ sơ đã duyệt. Câu ngoài phạm vi chuyển Chủ khách sạn.'}</Text>
        <Text style={styles.muted}>Nguồn công khai: hồ sơ duyệt phiên bản {setup.data.sourceVersion ?? '—'}. Chế độ: Tự trả lời thông tin đã duyệt.</Text>
      </InfoCard>
      <InfoCard>
        <SectionTitle>Thông tin chính thức trợ lý sử dụng</SectionTitle>
        {Object.entries(setup.data.officialInformation ?? {}).map(([key, value]) => value ? <OwnerDataRow key={key} label={fieldLabels[key] ?? key} value={value} /> : null)}
        {!setup.data.officialInformation ? <Text style={styles.muted}>Chưa có hồ sơ được duyệt.</Text> : null}
      </InfoCard>
      <OwnerButton label={setup.data.enabled ? 'Tắt trợ lý' : 'Bật trợ lý'} disabled={busy || (!setup.data.enabled && !setup.data.available)} onPress={() => void toggle()} />
      <InfoCard>
        <SectionTitle>Xem trước câu trả lời</SectionTitle>
        <TextInput {...questionFocus} accessibilityLabel="Câu hỏi thử" value={question} onChangeText={setQuestion} maxLength={300} style={[styles.input, ring]} placeholderTextColor={color.muted} placeholder="Nhập câu hỏi về khách sạn" />
        <OwnerButton label={busy ? "Đang xử lý…" : "Xem trước"} disabled={busy || !question.trim()} secondary onPress={() => void tryQuestion()} />
        {preview ? <View style={styles.preview}>
          <Text accessibilityLiveRegion="polite" style={styles.label}>{preview.status === "DRAFT" ? "Câu trả lời đề xuất" : "Chuyển Chủ khách sạn"}</Text>
          <Text style={styles.muted}>{preview.status === "DRAFT" ? preview.answer : preview.reason}</Text>
          {preview.sourceRefs?.length ? <Text style={styles.muted}>Nguồn · {preview.sourceRefs.map((ref) => ref.sourceType + " v" + ref.version).join(", ")}</Text> : null}
        </View> : null}
      </InfoCard>
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </OwnerScaffold>;
}

const styles = StyleSheet.create({
  label: { ...typography.label, fontFamily: typography.family.semibold, color: color.ai },
  preview: { backgroundColor: semantic.ai.surface, borderRadius: radius.md, padding: space.md, gap: space.xs },
  muted: { color: color.muted, ...typography.label, marginTop: space.xs },
  error: { color: ownerColors.danger },
  input: controlStyles.input,
});
