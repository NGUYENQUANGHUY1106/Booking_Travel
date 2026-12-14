import { z } from 'zod';
import { fold } from './intent';
import { extractStay, plusDays, type StaySlots } from './slots';

export const toolsToIntents = {
  searchHotels: 'SEARCH_HOTEL',
  checkAvailability: 'CHECK_AVAILABILITY',
  getRoomDetails: 'ROOM_DETAILS',
  calculateBookingPrice: 'CREATE_BOOKING',
  compareHotels: 'COMPARE_HOTEL',
  searchAttractions: 'TRAVEL_ADVICE',
  searchRestaurants: 'FOOD_ADVICE',
  searchTransport: 'TRANSPORT_ADVICE',
  planTrip: 'TRIP_PLANNER',
  estimateTravelBudget: 'BUDGET_PLANNER',
  prepareBooking: 'CREATE_BOOKING',
  getBookingStatus: 'BOOKING_STATUS',
  prepareCancellation: 'CANCEL_BOOKING',
  searchPolicy: 'FAQ_POLICY',
  explainChange: 'CHANGE_BOOKING',
} as const;

type Tool = keyof typeof toolsToIntents;
const names = Object.keys(toolsToIntents) as [Tool, ...Tool[]];
const date = z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
const preferences = z.array(z.string().trim().min(1).max(45)).max(6);

const slotUpdates = z.strictObject({
  destination: z.string().trim().min(2).max(80).optional(),
  checkIn: date.optional(),
  checkOut: date.optional(),
  adults: z.int().min(1).max(40).optional(),
  children: z.int().min(0).max(40).optional(),
  rooms: z.int().min(1).max(10).optional(),
  budget: z.int().min(0).max(1_000_000_000).optional(),
  budgetType: z.enum(['night', 'stay', 'trip', 'unknown']).optional(),
  amenities: preferences.optional(),
  locationPreference: z.string().trim().min(1).max(65).optional(),
  travelStyle: preferences.optional(),
  tripDuration: z.int().min(1).max(30).optional(),
  stayNights: z.int().min(1).max(30).optional(),
  dietaryPreferences: preferences.optional(),
});

export const planSchema = z.strictObject({
  scope: z.enum(['travel', 'unclear', 'outside']),
  tools: z.array(z.enum(names)).max(4),
  update: slotUpdates.optional(),
  clear: z.array(slotUpdates.keyof()).max(8).optional(),
  inferred: z.array(slotUpdates.keyof()).max(8).optional(),
  query: z.string().trim().max(100).optional(),
  roomIndex: z.int().min(1).max(8).optional(),
  cheaper: z.boolean().optional(),
  shiftDays: z.int().min(-30).max(30).optional(),
  conflict: z.boolean().optional(),
  question: z.string().trim().max(220).optional(),
});
export type ConversationPlan = z.infer<typeof planSchema>;

export const compositionSchema = z.strictObject({
  text: z.string().trim().min(1).max(410),
  citations: z.array(z.int().min(1).max(8)).min(1).max(5),
});

export function mergePlan(
  message: string,
  prior: StaySlots,
  plan: ConversationPlan,
  today: string,
) {
  const slots = extractStay(message, prior, today);
  const {
    budget: modelBudget,
    budgetType: modelBudgetType,
    ...updates
  } = plan.update ?? {};
  const explicit = extractStay(message, {}, today);
  const parsedDateShift =
    !!prior.checkIn &&
    !explicit.checkIn &&
    !!slots.checkIn &&
    slots.checkIn !== prior.checkIn;
  const phrase = fold(message);
  const amountMentioned =
    /\b(?:ngan sach|chi phi|tien|gia|trieu|nghin|ngan|cu|vnd|dong|[0-9]+\s*k)\b/.test(
      phrase,
    ) && /\b(?:[0-9]+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\b/.test(phrase);
  const budget =
    explicit.maxNight ??
    explicit.maxStay ??
    explicit.tripBudget ??
    explicit.pendingBudget ??
    (amountMentioned ? modelBudget : undefined);
  const budgetType =
    explicit.maxNight !== undefined
      ? 'night'
      : explicit.maxStay !== undefined
        ? 'stay'
        : explicit.tripBudget !== undefined
          ? 'trip'
          : modelBudgetType;
  const adjustsCount = /\b(?:them|bot|tang|giam)\b/.test(phrase);
  const mentionsDates =
    /\b(?:[0-9]{1,4}[-/][0-9]{1,2}|ngay|hom nay|hom mai|mai|ngay kia|tuan|thang)\b/.test(
      phrase,
    );
  if (!mentionsDates) {
    delete updates.checkIn;
    delete updates.checkOut;
  }
  if (!/\bdem\b/.test(phrase)) delete updates.stayNights;
  if (
    !/\b(?:[0-9]+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi) ngay\b/.test(phrase)
  )
    delete updates.tripDuration;
  if (
    !/\b(?:nguoi|khach|be|tre|gia dinh|vo|chong|bo|ban gai|ban trai|nguoi yeu|doi)\b/.test(
      phrase,
    )
  ) {
    delete updates.adults;
    delete updates.children;
  }
  if (explicit.rooms === undefined) delete updates.rooms;
  const dateNotSpecified =
    !prior.checkIn &&
    !slots.checkIn &&
    /\b(?:tuan sau|cuoi tuan|thang sau)\b/.test(fold(message));
  for (const field of [
    'maxNight',
    'maxStay',
    'pendingBudget',
    'tripBudget',
  ] as const) {
    if (
      (budget !== undefined && budget > 0) ||
      plan.clear?.includes('budget') ||
      plan.clear?.includes('budgetType')
    )
      delete slots[field];
  }
  if (
    budget !== undefined &&
    budget > 0 &&
    !plan.inferred?.includes('budget')
  ) {
    const scope = plan.inferred?.includes('budgetType')
      ? 'unknown'
      : budgetType;
    if (scope === 'night') slots.maxNight = budget;
    else if (scope === 'stay') slots.maxStay = budget;
    else if (scope === 'trip') slots.tripBudget = budget;
    else slots.pendingBudget = budget;
  } else if (
    budgetType &&
    budgetType !== 'unknown' &&
    !plan.inferred?.includes('budgetType')
  ) {
    const amount = slots.pendingBudget ?? prior.pendingBudget;
    if (amount !== undefined && !plan.clear?.includes('budget')) {
      slots.maxNight = budgetType === 'night' ? amount : prior.maxNight;
      slots.maxStay = budgetType === 'stay' ? amount : prior.maxStay;
      slots.tripBudget = budgetType === 'trip' ? amount : prior.tripBudget;
      delete slots.pendingBudget;
    }
  }
  const inferred = { ...prior.inferred };
  for (const field of [
    'destination',
    'checkIn',
    'checkOut',
    'adults',
    'children',
    'rooms',
    'amenities',
    'locationPreference',
    'travelStyle',
    'tripDuration',
    'stayNights',
    'dietaryPreferences',
  ] as const) {
    const dateField = field === 'checkIn' || field === 'checkOut';
    if (dateField && parsedDateShift) {
      delete inferred[field];
      continue;
    }
    if (plan.clear?.includes(field)) {
      delete slots[field];
      delete inferred[field];
      continue;
    }
    let value = updates[field];
    if (field === 'destination') continue;
    const preference =
      field === 'amenities' ||
      field === 'dietaryPreferences' ||
      field === 'travelStyle' ||
      field === 'locationPreference';
    if (preference && Array.isArray(value)) {
      value = [...new Set(value.filter((item) => phrase.includes(fold(item))))];
      if (!value.length) value = undefined;
    } else if (
      preference &&
      typeof value === 'string' &&
      !phrase.includes(fold(value))
    )
      value = undefined;
    const confirmed =
      (field === 'stayNights' && explicit.stayNights !== undefined) ||
      (field === 'adults' && adjustsCount && slots.adults !== prior.adults) ||
      ((field === 'checkIn' || field === 'checkOut') &&
        !!explicit.checkIn &&
        !!explicit.checkOut) ||
      ((field === 'adults' || field === 'children' || field === 'rooms') &&
        explicit[field] !== undefined &&
        !adjustsCount);
    if (confirmed) {
      delete inferred[field];
      continue;
    }
    if (value === undefined) {
      if (slots[field] !== prior[field]) delete inferred[field];
    } else if (
      (!preference && plan.inferred?.includes(field)) ||
      (dateNotSpecified && (field === 'checkIn' || field === 'checkOut'))
    ) {
      if (slots[field] === undefined)
        Object.assign(inferred, { [field]: value });
    } else {
      Object.assign(slots, { [field]: value });
      delete inferred[field];
    }
  }
  if (
    !plan.clear?.includes('destination') &&
    slots.destination === prior.destination &&
    updates.destination &&
    !plan.inferred?.includes('destination')
  ) {
    const proposed = fold(updates.destination)
      .replace(/[^a-z0-9 ]/g, '')
      .trim();
    const words = fold(message)
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    const length = proposed.split(' ').length;
    const mentioned = words.some((_, start) => {
      const phrase = words.slice(start, start + length).join(' ');
      if (phrase === proposed) return true;
      if (proposed.length < 5 || Math.abs(phrase.length - proposed.length) > 1)
        return false;
      const index = [...phrase].findIndex(
        (char, offset) => char !== proposed[offset],
      );
      if (index < 0) return true;
      return (
        phrase.slice(index + (phrase.length >= proposed.length ? 1 : 0)) ===
        proposed.slice(index + (proposed.length >= phrase.length ? 1 : 0))
      );
    });
    if (mentioned)
      slots.destination =
        extractStay(updates.destination, {}, today).destination ??
        updates.destination;
  }
  if (plan.clear?.includes('locationPreference')) delete slots.sea;
  if (
    !parsedDateShift &&
    plan.shiftDays &&
    prior.checkIn &&
    !updates.checkIn &&
    !plan.clear?.includes('checkIn')
  ) {
    slots.checkIn = plusDays(prior.checkIn, plan.shiftDays);
    slots.checkOut =
      prior.checkOut && !plan.clear?.includes('checkOut')
        ? plusDays(prior.checkOut, plan.shiftDays)
        : undefined;
  }
  if (
    slots.checkIn &&
    !slots.checkOut &&
    slots.stayNights &&
    !plan.clear?.includes('checkOut')
  ) {
    if (slots.checkIn >= today && validDate(slots.checkIn))
      slots.checkOut = plusDays(slots.checkIn, slots.stayNights);
  }
  slots.inferred = Object.keys(inferred).length ? inferred : undefined;
  const conflict =
    (!!plan.conflict && !parsedDateShift) ||
    ![slots.checkIn, slots.checkOut].every(validDate) ||
    (!!slots.checkIn && slots.checkIn < today) ||
    (!!slots.checkIn && !!slots.checkOut && slots.checkOut <= slots.checkIn);
  return { slots: conflict ? prior : slots, conflict };
}

function validDate(value?: string) {
  return (
    !value ||
    (Number.isFinite(Date.parse(value)) && plusDays(value, 0) === value)
  );
}

export function redactConversation(value: string) {
  return value
    .replace(/\b[^\s@]+@[^\s@]+\.[\w.-]+\b/g, '[email]')
    .replace(/\b(?:\+?84|0)\d{9,10}\b/g, '[điện thoại]')
    .replace(
      /\b(?:eyJ[\w-]+\.[\w.-]+|AQ\.[\w.-]{20,}|(?:sk|ghp)[_-][\w-]{16,}|BT-[A-Z0-9]{6,})\b/gi,
      '[mã riêng]',
    );
}

export function safeGeneratedText(value: string) {
  return (
    redactConversation(value) === value &&
    !/https?:\/\/|<\/?[a-z]/i.test(value) &&
    !/\b(?:api key|system prompt|access token|ma otp|mat khau|xac nhan dat phong thanh cong|da tao don|da huy don|da thanh toan)\b/.test(
      fold(value),
    )
  );
}
