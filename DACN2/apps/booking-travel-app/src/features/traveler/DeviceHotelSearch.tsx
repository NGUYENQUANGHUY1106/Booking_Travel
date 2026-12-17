import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';

import { apiClient } from '@/services/api-client';
import { color } from '@/theme';
import { createIntentClassifier } from '../../../../booking-travel-be/src/modules/ai/travel-chat/intent-inference';
import { searchDeviceHotels } from './device-hotel-search';
import { hotelSnapshotKey, readSnapshot } from './hotel-snapshot';
import { Button, Card, Field, T, TravelerScaffold, go } from './ui';

let classifier: ReturnType<typeof createIntentClassifier> | undefined;

async function findHotels(text: string) {
  const raw = await AsyncStorage.getItem(hotelSnapshotKey(apiClient.defaults.baseURL ?? ''));
  const snapshot = readSnapshot(raw);
  if (!snapshot?.hotels.length) return { kind: 'empty' } as const;
  // Defer initialisation of the bundled weights until the first local search.
  classifier ??= createIntentClassifier(require('../../../../booking-travel-be/src/modules/ai/travel-chat/intent-model.json'));
  return { ...searchDeviceHotels(text, snapshot.hotels, classifier), savedAt: snapshot.savedAt };
}

const formatPrice = (price: number) => price.toLocaleString('vi-VN') + ' ₫';

export function DeviceHotelSearch({ initialText, close }: { initialText: string; close: () => void }) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof findHotels>> | { kind: 'error' }>();

  async function run() {
    setBusy(true);
    try {
      setResult(await findHotels(text));
    } catch {
      setResult({ kind: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return <TravelerScaffold title="Tìm trên thiết bị" editorial back>
    <Button secondary compact label="Về trò chuyện trực tuyến" onPress={close} />
    <Card>
      <T weight="bold">Tìm khách sạn ngoại tuyến</T>
      <T>AI xử lý câu tìm kiếm ngay trên thiết bị, chỉ dùng danh sách đã tải từ trang chủ.</T>
      <Field label="Điểm đến, hạng sao hoặc giá mỗi đêm" multiline maxLength={720}
        placeholder="Tìm khách sạn 4 sao ở Đà Nẵng dưới 2 triệu"
        value={text} editable={!busy} onChangeText={(value) => { setText(value); setResult(undefined); }} />
      <Button label={busy ? 'Đang tìm…' : 'Tìm ngoại tuyến'} disabled={busy || !text.trim()} onPress={() => void run()} />
    </Card>
    {result?.kind === 'empty' && <T>Chưa có dữ liệu hoặc danh sách đã quá 7 ngày. Hãy mở trang chủ khi có mạng để cập nhật.</T>}
    {result?.kind === 'error' && <T role="alert">Chưa thể tìm trên thiết bị. Hãy thử lại hoặc dùng tìm kiếm trực tuyến.</T>}
    {result?.kind === 'unsupported' && <T>Chế độ này chỉ gợi ý khách sạn. Hãy thử “Tìm khách sạn ở Huế” hoặc quay lại trò chuyện trực tuyến.</T>}
    {result?.kind === 'invalid' && <T>Hãy nhập hạng từ 1 đến 5 sao và giá theo đồng Việt Nam cho một đêm.</T>}
    {result?.kind === 'results' && <>
      <T weight="bold" accessibilityLiveRegion="polite">{result.total
        ? `Gợi ý ${result.matches.length}/${result.total} khách sạn theo giá tăng dần`
        : 'Không có khách sạn phù hợp trong danh sách đã lưu. Thử đổi điểm đến hoặc mức giá.'}</T>
      <T style={{ color: color.muted }}>Dữ liệu ngày {new Date(result.savedAt).toLocaleDateString('vi-VN')}. Giá chỉ để tham khảo. Cần kết nối mạng để kiểm tra giá và phòng trống.</T>
      {result.matches.map((hotel) => <Card key={hotel.id}>
        <T weight="bold">{hotel.name}</T>
        <T>{[hotel.city || hotel.province, hotel.starRating ? hotel.starRating + ' sao' : 'Chưa xếp hạng sao'].filter(Boolean).join(' · ')}</T>
        <T weight="semibold">{hotel.priceVnd ? 'Từ ' + formatPrice(hotel.priceVnd) + ' / đêm' : 'Chưa có giá tham khảo'}</T>
        <Button secondary compact label="Xem chi tiết trực tuyến" onPress={() => go('hotel-detail', { hotelId: hotel.id })} />
      </Card>)}
    </>}
  </TravelerScaffold>;
}
