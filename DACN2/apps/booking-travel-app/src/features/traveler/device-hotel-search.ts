import type { createIntentClassifier } from '../../../../booking-travel-be/src/modules/ai/travel-chat/intent-inference';
import type { SavedHotel } from './hotel-snapshot';

type Classifier = ReturnType<typeof createIntentClassifier>;
type PriceLimit = { amount: number; minimum: boolean; strict: boolean };

const pricePattern = /\b(khong qua|toi da|duoi|den|tu|tren|toi thieu)?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(?:\s*(trieu|tr|nghin|ngan|k|vnd|dong|d|₫))?(?![a-z0-9])/g;
const starsPattern = /\b(\d+)\s*(?:sao\b|\*)/;
const lodging = /\b(khach san|ks|cho o|noi o|cho nghi|cho ngu|nha nghi|phong|hotel|homestay|resort|villa)\b/g;

function priceMatches(value: number | null, limits: PriceLimit[]) {
  return limits.every(({ amount, minimum, strict }) => {
    if (value === null) return false;
    if (value === amount) return !strict;
    return minimum ? value > amount : value < amount;
  });
}

function locationKey(text: string) {
  // Keep place names intact when stripping search terms like "phòng", "cần" and "mình".
  return text.replace(/\b(tp\.? ?hcm|hcm|sai gon|saigon)\b/g, 'ho chi minh')
    .replace(/\b(hai phong|ho chi minh|can tho|gia lai|dong nai|dong thap)\b/g, (name) => name.replace(/ /g, ''))
    .replace(/\bhn\b/g, 'ha noi').replace(/\bdn\b/g, 'da nang')
    .replace(/\b(thanh pho|tp|tinh|quan|huyen|phuong)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function searchDeviceHotels(input: string, hotels: readonly SavedHotel[], classifier: Classifier) {
  const text = classifier.fold(input);
  const { label } = classifier.predictIntent(input);
  const starMatch = starsPattern.exec(text);
  const stars = Number(starMatch?.[1] ?? 0);
  const limits: PriceLimit[] = [];
  const rest = text.replace(pricePattern, (match, op: string, digits: string, unit: string) => {
    if (!unit && digits.replace(/[.,]/g, '').length < 5) return match;
    const scale = /^(trieu|tr)$/.test(unit) ? 1_000_000 : /^(nghin|ngan|k)$/.test(unit) ? 1000 : 1;
    const amount = Number(scale === 1 ? digits.replace(/[.,]/g, '') : digits.replace(',', '.')) * scale;
    limits.push({ amount, minimum: ['tu', 'tren', 'toi thieu'].includes(op), strict: ['duoi', 'tren'].includes(op) });
    return ' ';
  });
  const search = ['SEARCH_HOTEL', 'CHECK_AVAILABILITY'].includes(label);
  const area = locationKey(rest.replace(starsPattern, ' '));
  const cityOnly = area && hotels.some(({ city, province }) =>
    [city, province].some((field) => field && locationKey(classifier.fold(field)) === area));
  if (!text || /\b(huy|doi phong|thanh toan|hoan tien|don dat|hoa don|lich trinh|dat giup|ma qr|an gi|di choi)\b/.test(text)
    || (!search && !cityOnly && !area.match(lodging) && !starMatch && !limits.length)) {
    return { kind: 'unsupported' } as const;
  }
  if (stars > 5 || (starMatch && stars < 1) || limits.some(({ amount }) => !Number.isFinite(amount) || amount <= 0)
    || /\b(tong|ca chuyen|ca ky|usd)\b/.test(text)) {
    return { kind: 'invalid' } as const;
  }

  // Preserve unrecognised destinations so a missing city never falls back to all hotels.
  const location = cityOnly ? area : locationKey(area.replace(lodging, ' ')
    .replace(/\b(tim|kiem|goi y|cho toi|cho minh|minh|toi|muon|can|giup|co|con|nao|khong|o|tai|khu vuc|gia|re|nhat|ngan sach|moi dem|dem|mot dem|vnd|dong|nhe|noi luu tru|noi nghi ngoi|mot)\b/g, ' '));
  const matches = hotels.filter((hotel) => {
    if ((stars && hotel.starRating !== stars) || !priceMatches(hotel.priceVnd, limits)) return false;
    return !location || [hotel.city, hotel.province, hotel.name].some((field) =>
      field && (' ' + locationKey(classifier.fold(field)) + ' ').includes(' ' + location + ' '));
  });
  matches.sort((a, b) => (a.priceVnd ?? Infinity) - (b.priceVnd ?? Infinity) || b.starRating - a.starRating);
  return { kind: 'results', matches: matches.slice(0, 5), total: matches.length } as const;
}
