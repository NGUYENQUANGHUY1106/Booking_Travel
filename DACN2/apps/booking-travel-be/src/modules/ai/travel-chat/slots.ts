import { todayInVietnam } from '../../rooms/inventory';
import { fold } from './intent';

export type StaySlots = {
  destination?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  rooms?: number;
  maxNight?: number;
  maxStay?: number;
  pendingBudget?: number;
  tripBudget?: number;
  amenities?: string[];
  sea?: boolean;
  locationPreference?: string;
  travelStyle?: string[];
  tripDuration?: number;
  stayNights?: number;
  dietaryPreferences?: string[];
  inferred?: Partial<
    Record<
      | 'destination'
      | 'checkIn'
      | 'checkOut'
      | 'adults'
      | 'children'
      | 'rooms'
      | 'amenities'
      | 'locationPreference'
      | 'travelStyle'
      | 'tripDuration'
      | 'stayNights'
      | 'dietaryPreferences',
      string | number | string[]
    >
  >;
};

// Accent folding would otherwise turn "Hải Phòng" into a request for two rooms.
export function foldStay(message: string) {
  return fold(message.normalize('NFC').replace(/hải\s+phòng/giu, 'haiphong'))
    .replace(/\bhai phong(?= co gi| an gi| di dau| noi tieng)/g, 'haiphong')
    .replace(/\b(o|tai|den|du lich) hai phong\b/g, '$1 haiphong');
}

const places: [RegExp, string][] = [
  [/\bhaiphong\b/, 'Hải Phòng'],
  [/\b(da nang|danang|dn)\b/, 'Đà Nẵng'],
  [/\b(hoi an|hoian)\b/, 'Hội An'],
  [/\b(hue|thua thien)\b/, 'Huế'],
  [/\b(ha noi|hanoi|hn)\b/, 'Hà Nội'],
  [/\b(ho chi minh|sai gon|saigon|sg|hcm)\b/, 'Hồ Chí Minh'],
  // Recognize current provinces and common visitor destinations without loading the full address catalog.
  ...[
    'Quảng Trị',
    'Quảng Bình',
    'Quảng Nam',
    'Quảng Ngãi',
    'Quảng Ninh',
    'Hạ Long',
    'Ninh Bình',
    'Hà Giang',
    'Cao Bằng',
    'Bắc Ninh',
    'Điện Biên',
    'Lai Châu',
    'Lạng Sơn',
    'Lào Cai',
    'Sơn La',
    'Sa Pa',
    'Tuyên Quang',
    'Thái Nguyên',
    'Phú Thọ',
    'Hưng Yên',
    'Thanh Hóa',
    'Nghệ An',
    'Hà Tĩnh',
    'Gia Lai',
    'Khánh Hòa',
    'Đắk Lắk',
    'Lâm Đồng',
    'Đà Lạt',
    'Nha Trang',
    'Quy Nhơn',
    'Phú Yên',
    'Cần Thơ',
    'Phú Quốc',
    'Đồng Nai',
    'Tây Ninh',
    'Đồng Tháp',
    'Vĩnh Long',
    'An Giang',
    'Cà Mau',
    'Vũng Tàu',
    'Côn Đảo',
    'Mũi Né',
    'Nhật Bản',
    'Hàn Quốc',
    'Thái Lan',
    'Singapore',
  ].map((name): [RegExp, string] => [
    new RegExp('\\b' + fold(name) + '\\b'),
    name,
  ]),
];
const numbers: Record<string, number | undefined> = {
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  nam: 5,
};

export function isDestinationOnly(message: string) {
  const text = foldStay(message)
    .replace(/[.!?,]+$/, '')
    .trimEnd();
  return places.some(([pattern]) => pattern.exec(text)?.[0] === text);
}

export function plusDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function dateFromText(text: string, today: string) {
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const local = text.match(/^(\d{1,2})[/](\d{1,2})(?:[/](\d{4}))?$/);
  const parts = match
    ? [match[1], match[2], match[3]]
    : local
      ? [
          local[3] ?? today.slice(0, 4),
          local[2].padStart(2, '0'),
          local[1].padStart(2, '0'),
        ]
      : [];
  const date = parts.join('-');
  if (!date || !Number.isFinite(Date.parse(date)) || plusDays(date, 0) !== date)
    return undefined;
  if (local && !local[3] && date < today)
    return parts
      .map((part, index) => (index === 0 ? String(+part + 1) : part))
      .join('-');
  return date;
}

export function extractStay(
  message: string,
  prior: StaySlots = {},
  today = todayInVietnam(),
) {
  const text = foldStay(message);
  const destination = places.find(([pattern]) => pattern.test(text))?.[1];
  const parts = [
    ...text.matchAll(
      /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/]\d{1,2}(?:[/]\d{4})?)\b/g,
    ),
  ];
  const dates = parts.map(([date]) => dateFromText(date, today));
  const relative = text.match(/\b(ngay mai|hom nay|ngay kia)\b/)?.[1];
  const first =
    dates[0] ??
    (relative
      ? plusDays(
          today,
          relative === 'hom nay' ? 0 : relative === 'ngay mai' ? 1 : 2,
        )
      : undefined);
  const nightsWord = text.match(/\b(\d{1,2}|mot|hai|ba|bon|nam) dem\b/)?.[1];
  const nights = nightsWord
    ? (numbers[nightsWord] ?? Number(nightsWord))
    : undefined;
  const shift = /\bdoi sang tuan sau\b/.test(text)
    ? 7
    : /\bdoi sang hom sau\b/.test(text)
      ? 1
      : 0;
  const slots = { ...prior };
  if (destination) slots.destination = destination;
  if (nights && nights <= 30 && !/\/\s*dem|moi dem/.test(text))
    slots.stayNights = nights;
  if (shift && prior.checkIn) {
    slots.checkIn = plusDays(prior.checkIn, shift);
    slots.checkOut = prior.checkOut
      ? plusDays(prior.checkOut, shift)
      : undefined;
  } else if (first) {
    slots.checkIn = first;
    slots.checkOut =
      dates[1] ??
      (slots.stayNights ? plusDays(first, slots.stayNights) : undefined);
  } else if (parts.length) {
    slots.checkIn = undefined;
    slots.checkOut = undefined;
  }
  const people = (pattern: RegExp) => {
    const match = text.match(pattern)?.[1];
    return match ? (numbers[match] ?? Number(match)) : undefined;
  };
  const adults = people(
    /\b(\d{1,2}|mot|hai|ba|bon|nam)\s*(?:nguoi|khach)(?!\s*(?:em|nho))\b/,
  );
  const children = people(
    /\b(\d{1,2}|mot|hai|ba|bon|nam)\s*(?:tre em|tre|be)\b/,
  );
  const rooms = people(/\b(\d{1,2}|mot|hai(?=\s)|ba|bon|nam)\s*phong\b/);
  const relativeAdults = text.match(
    /\b(them|bot|tang|giam)\s+(\d{1,2}|mot|hai|ba|bon|nam)\s*(?:nguoi|khach)(?!\s*(?:em|nho))\b/,
  );
  if (relativeAdults) {
    const count = numbers[relativeAdults[2]] ?? Number(relativeAdults[2]);
    const delta =
      (['them', 'tang'].includes(relativeAdults[1]) ? 1 : -1) * count;
    if (prior.adults && prior.adults + delta >= 1 && prior.adults + delta <= 40)
      slots.adults = prior.adults + delta;
  } else if (adults !== undefined) slots.adults = adults;
  if (children !== undefined) slots.children = children;
  if (rooms !== undefined) slots.rooms = rooms;
  const money = text.match(
    /\b(\d+(?:[.,]\d+)?)\s*(trieu|cu|nghin|ngan|vnd|dong|k)\b/,
  );
  const perNight =
    /\/\s*dem|moi dem/.test(text) || (!!money && /\bmot dem\b/.test(text));
  const wholeTrip = /\bca chuyen\b/.test(text);
  const wholeStay = /ca ky|ca chuyen|tong|toan bo/.test(text);
  if (money || ((perNight || wholeStay) && prior.pendingBudget !== undefined)) {
    const amount = money
      ? Math.round(
          Number(money[1].replace(',', '.')) *
            (['trieu', 'cu'].includes(money[2])
              ? 1_000_000
              : ['k', 'nghin', 'ngan'].includes(money[2])
                ? 1000
                : 1),
        )
      : prior.pendingBudget!;
    if (perNight || wholeStay) {
      delete slots.pendingBudget;
      if (perNight) slots.maxNight = amount;
      else if (wholeTrip) slots.tripBudget = amount;
      else slots.maxStay = amount;
    } else slots.pendingBudget = amount;
  }
  if (/\b(?:gan bien|sat bien|ven bien)\b/.test(text))
    slots.locationPreference = 'gần biển';
  if (/\bhuong bien\b/.test(text)) slots.sea = true;
  const amenities = [
    ['wifi', 'WiFi'],
    ['ho boi', 'Hồ bơi'],
    ['be boi', 'Hồ bơi'],
    ['bua sang', 'Bữa sáng'],
    ['bai do xe', 'Bãi đỗ xe'],
    ['dieu hoa', 'Điều hòa'],
  ]
    .filter(([match]) => text.includes(match))
    .map(([, name]) => name);
  if (amenities.length) slots.amenities = [...new Set(amenities)];
  return slots;
}

export function validStay(slots: StaySlots, today = todayInVietnam()) {
  const {
    checkIn,
    checkOut,
    adults,
    children = 0,
    rooms = 1,
    maxNight = 0,
    maxStay = 0,
  } = slots;
  return (
    !!checkIn &&
    !!checkOut &&
    checkIn >= today &&
    checkIn < checkOut &&
    checkOut <= plusDays(checkIn, 30) &&
    !!adults &&
    adults <= 40 &&
    children <= 40 &&
    rooms >= 1 &&
    rooms <= 10 &&
    maxNight <= 1_000_000_000 &&
    maxStay <= 1_000_000_000
  );
}
