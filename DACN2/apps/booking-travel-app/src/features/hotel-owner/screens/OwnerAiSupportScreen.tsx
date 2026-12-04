import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import { useTravelerStore } from '../../traveler/store';
import { InfoCard, OwnerButton, OwnerScaffold, SectionTitle } from '../components';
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
    {hotels.isError || setup.isError ? <Text accessibilityRole="alert" style={styles.error}>Không tải được cấu hình trợ lý. Hãy kiểm tra kết nối rồi thử lại.</Text> : null}
    {hotels.data?.length === 0 ? <InfoCard><Text style={styles.muted}>Bạn chưa có khách sạn để thiết lập trợ lý AI.</Text></InfoCard> : null}
    {hotels.data?.map((hotel) => <OwnerButton key={hotel.id} label={`${hotel.name}${hotel.id === hotelId ? ' ✓' : ''}`} secondary={hotel.id !== hotelId} onPress={() => { setSelected(hotel.id); setPreview(null); }} />)}
    {setup.data ? <>
      <InfoCard>
        <SectionTitle>{setup.data.available ? (setup.data.enabled ? 'Đang bật' : 'Bản nháp') : 'Chưa khả dụng'}</SectionTitle>
        <Text style={styles.muted}>{setup.data.reason ?? 'Trợ lý tự gửi câu trả lời có dữ kiện rõ trong hồ sơ đã duyệt. Câu ngoài phạm vi chuyển Chủ khách sạn.'}</Text>
        <Text style={styles.muted}>Nguồn công khai: hồ sơ duyệt phiên bản {setup.data.sourceVersion ?? '—'}. Chế độ: Tự trả lời thông tin đã duyệt.</Text>
      </InfoCard>
      <InfoCard>
        <SectionTitle>Thông tin chính thức trợ lý sử dụng</SectionTitle>
        {Object.entries(setup.data.officialInformation ?? {}).map(([key, value]) => value ? <Text key={key} style={styles.muted}>{fieldLabels[key] ?? key}: {value}</Text> : null)}
        {!setup.data.officialInformation ? <Text style={styles.muted}>Chưa có hồ sơ được duyệt.</Text> : null}
      </InfoCard>
      <OwnerButton label={setup.data.enabled ? 'Tắt trợ lý' : 'Bật trợ lý'} disabled={busy || (!setup.data.enabled && !setup.data.available)} onPress={() => void toggle()} />
      <InfoCard>
        <SectionTitle>Xem trước câu trả lời</SectionTitle>
        <TextInput accessibilityLabel="Câu hỏi thử" value={question} onChangeText={setQuestion} maxLength={300} style={styles.input} placeholder="Nhập câu hỏi về khách sạn" />
        <OwnerButton label="Xem trước" disabled={busy || !question.trim()} secondary onPress={() => void tryQuestion()} />
        {preview ? <Text style={styles.muted}>{preview.status === 'DRAFT' ? `Đề xuất: ${preview.answer}` : `Chuyển Chủ khách sạn: ${preview.reason}`}{preview.sourceRefs?.length ? `\nNguồn: ${preview.sourceRefs.map((ref) => `${ref.sourceType} v${ref.version}`).join(', ')}` : ''}</Text> : null}
      </InfoCard>
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </OwnerScaffold>;
}

const styles = StyleSheet.create({
  muted: { color: ownerColors.muted, marginTop: 8 },
  error: { color: ownerColors.danger },
  input: { backgroundColor: '#fff', borderColor: '#CBD5E1', borderWidth: 1, borderRadius: 10, padding: 12, marginVertical: 12 },
});
