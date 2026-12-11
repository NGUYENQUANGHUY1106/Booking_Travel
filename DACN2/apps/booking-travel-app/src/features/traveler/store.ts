import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { isAxiosError } from 'axios';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import type { UserRole } from '@/features/auth';
import { authApi } from '@/features/auth';
import { setApiAccessToken, setApiRefreshHandler } from '@/services/api-client';
import { ownerHotelDraftKey } from '@/features/hotel-owner/hotels/draft-storage';

import { type AccommodationType, type Amenity } from './data';
import type { DisplayPreferences } from './display-preferences';
import { calculateBookingQuote } from './pricing';
import type { ProfileGender } from './profile-api';
import { confirmedStayForHotel, guestContextKey, type StaySelection, validStayDates } from './stay-context';

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'EXPIRED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'REFUND_PENDING' | 'REFUNDED';
export type MockSessionRole = 'USER' | 'HOTEL_OWNER' | 'ADMIN';

export interface ApiSessionInput {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

export interface MockBooking {
  id: string;
  code?: string;
  hotelId: string;
  hotelName?: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName?: string;
  room: string;
  amount: number;
  currency?: string;
  status: BookingStatus;
  live?: boolean;
}

export interface MockReview {
  bookingId: string;
  rating: number;
  text: string;
  criteria: Record<string, number>;
  imageUri?: string;
}

export interface SearchFilters {
  types: AccommodationType[];
  amenities: Amenity[];
  minPrice: number;
  maxPrice: number;
  stars: number[];
  minRating: number;
  freeCancellation: boolean;
}

export type SortKey = 'recommended' | 'priceAsc' | 'priceDesc' | 'rating' | 'nearest' | 'popular' | 'deals';

interface TravelerState {
  serverBooking: { id: string; code: string; hotelName: string; roomName: string; checkIn: string; checkOut: string; totalAmount: string; currency: string; status: string } | null;
  setServerBooking: (booking: TravelerState['serverBooking']) => void;
  session: { mode: 'mock'; email: string; role: MockSessionRole } | { mode: 'api'; userId: string; email: string; role: UserRole; accessToken: string; refreshToken: string; sessionId: string } | null;
  profile: { name: string; email: string; phone: string; avatarUrl: string; dateOfBirth: string; gender: ProfileGender | null; nationality: string; address: string; createdAt: string; emailVerified: boolean; phoneVerified: boolean; language: string; currency: string; preferences: string[] };
  destination: string;
  checkIn: string;
  checkOut: string;
  staySelection: StaySelection | null;
  adults: number;
  children: number;
  rooms: number;
  filters: SearchFilters;
  sort: SortKey;
  favorites: string[];
  compare: string[];
  selectedHotelId: string;
  selectedRoom: string;
  selectedRoomId: string;
  selectedRoomPrice: number | null;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestConfirmedKey: string;
  specialRequest: string;
  voucher: string;
  paymentMethod: 'card' | 'bank' | 'wallet';
  selectedBookingId: string | null;
  bookings: MockBooking[];
  notificationSettings: { booking: boolean; deal: boolean; chat: boolean };
  aiMessages: { id: string; text: string; mine: boolean }[];
  aiConversationId: string;
  aiGuestSessionId: string;
  aiConsentToSave: boolean;
  tripBudget: number;
  travelPlanCreated: boolean;
  packingItems: { id: string; label: string; checked: boolean }[];
  reviews: MockReview[];
  login: (email: string, role?: MockSessionRole) => void;
  loginWithApiSession: (session: ApiSessionInput) => void;
  guestDisplayPreferences: DisplayPreferences;
  setGuestDisplayPreferences: (value: DisplayPreferences) => void;
  logout: () => void;
  updateProfile: (patch: Partial<TravelerState['profile']>) => void;
  setSearch: (patch: Partial<Pick<TravelerState, 'destination' | 'checkIn' | 'checkOut' | 'adults' | 'children' | 'rooms'>>) => void;
  confirmStay: (checkIn: string, checkOut: string, hotelId?: string) => boolean;
  setFilters: (patch: Partial<SearchFilters>) => void;
  resetFilters: () => void;
  setSort: (sort: SortKey) => void;
  toggleFavorite: (hotelId: string) => void;
  toggleCompare: (hotelId: string) => void;
  removeComparedHotels: (hotelIds: string[]) => void;
  selectHotel: (hotelId: string, inheritSearch?: boolean) => void;
  selectRoom: (room: string, roomId?: string, price?: number) => void;
  setBookingDraft: (patch: Partial<Pick<TravelerState, 'guestName' | 'guestEmail' | 'guestPhone' | 'specialRequest' | 'voucher' | 'paymentMethod' | 'selectedBookingId'>>) => void;
  confirmGuestDetails: (guest: { guestName: string; guestEmail: string; guestPhone: string; specialRequest: string }) => void;
  recordBooking: (booking: MockBooking) => void;
  createBooking: () => string;
  updateBooking: (id: string, status: BookingStatus) => void;
  setNotificationSettings: (patch: Partial<TravelerState['notificationSettings']>) => void;
  addAiMessage: (text: string, mine: boolean) => void;
  setAiConversation: (conversationId: string, guestSessionId?: string | null) => void;
  setAiConsentToSave: (value: boolean) => void;
  setTripBudget: (value: number) => void;
  setTravelPlanCreated: (value: boolean) => void;
  addPackingItem: (label: string) => void;
  togglePackingItem: (id: string) => void;
  removePackingItem: (id: string) => void;
  addReview: (review: MockReview) => void;
  removeReview: (bookingId: string) => void;
}

const CLEAR_FILTERS: SearchFilters = { types: [], amenities: [], minPrice: 0, maxPrice: 5000000, stars: [], minRating: 0, freeCancellation: false };
const INITIAL_FILTERS: SearchFilters = { ...CLEAR_FILTERS };
const SESSION_STORAGE_KEY = 'booking-travel-user-mock-session';
const EMPTY_PERSONAL_PROFILE = {
  phone: '', avatarUrl: '', dateOfBirth: '', gender: null,
  nationality: '', address: '', createdAt: '', emailVerified: false,
  phoneVerified: false,
} as const;
const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  EXPIRED: [],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED'],
  CHECKED_IN: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: ['REFUND_PENDING'],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
};

const storage: StateStorage = {
  getItem: async (key) => {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    let data = await AsyncStorage.getItem(key);
    if (!data) {
      const legacy = await SecureStore.getItemAsync(key);
      if (legacy) {
        await storage.setItem(key, legacy);
        await SecureStore.deleteItemAsync(key);
        data = await AsyncStorage.getItem(key);
      }
    }
    const session = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
    if (!data && !session) return null;
    const envelope = data ? JSON.parse(data) : { state: {}, version: 0 };
    envelope.state.session = session ? JSON.parse(session) : null;
    return JSON.stringify(envelope);
  },
  setItem: async (key, value) => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    const envelope = JSON.parse(value);
    const session = envelope.state.session;
    delete envelope.state.session;
    await AsyncStorage.setItem(key, JSON.stringify(envelope));
    if (session) await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
    else await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
  },
  removeItem: async (key) => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    await Promise.all([AsyncStorage.removeItem(key), SecureStore.deleteItemAsync(SESSION_STORAGE_KEY)]);
  },
};

export const useTravelerStore = create<TravelerState>()(
  persist(
    (set, get) => ({
      session: null,
      serverBooking: null,
      setServerBooking: (serverBooking) => set({ serverBooking }),
      profile: { name: 'Nguyễn Minh Quang', email: 'quang051005@gmail.com', phone: '', avatarUrl: '', dateOfBirth: '', gender: null, nationality: '', address: '', createdAt: '', emailVerified: false, phoneVerified: false, language: 'Tiếng Việt', currency: 'VND', preferences: ['Biển', 'Ẩm thực'] },
      destination: 'Đà Nẵng',
      checkIn: '',
      checkOut: '',
      staySelection: null,
      adults: 2,
      children: 0,
      rooms: 1,
      filters: INITIAL_FILTERS,
      sort: 'priceAsc',
      favorites: ['blue-horizon'],
      compare: [],
      selectedHotelId: 'blue-horizon',
      selectedRoom: 'Deluxe Sea View',
      selectedRoomId: '',
      selectedRoomPrice: null,
      guestName: '',
      guestEmail: '',
      guestPhone: '',
      guestConfirmedKey: '',
      specialRequest: '',
      voucher: 'TRAVEL12',
      paymentMethod: 'card',
      selectedBookingId: 'BT-DEMO-002',
      bookings: [
        { id: 'BT-DEMO-002', hotelId: 'blue-horizon', checkIn: '2026-10-12', checkOut: '2026-10-15', guests: 2, room: 'Deluxe Sea View', amount: 4350000, status: 'CONFIRMED' },
        { id: 'BT-DEMO-003', hotelId: 'seabreeze', checkIn: '2026-10-12', checkOut: '2026-10-15', guests: 2, room: 'Deluxe Sea View', amount: 3570000, status: 'CONFIRMED' },
        { id: 'BT-DEMO-001', hotelId: 'blue-horizon', checkIn: '2026-09-12', checkOut: '2026-09-15', guests: 2, room: 'Deluxe Sea View', amount: 4188000, status: 'COMPLETED' },
      ],
      notificationSettings: { booking: true, deal: true, chat: true },
      aiMessages: [],
      aiConversationId: '',
      aiGuestSessionId: '',
      aiConsentToSave: false,
      tripBudget: 6000000,
      guestDisplayPreferences: { displayLanguage: 'vi', displayCurrency: 'VND' },
      setGuestDisplayPreferences: (guestDisplayPreferences) => set({ guestDisplayPreferences }),
      travelPlanCreated: false,
      packingItems: ['Giấy tờ tùy thân', 'Xác nhận đặt phòng & QR', 'Kem chống nắng', 'Sạc điện thoại', 'Trang phục đi biển'].map((label, index) => ({ id: `default-${index}`, label, checked: false })),
      reviews: [],
      login: (email, role = 'USER') => set((state) => ({ session: { mode: 'mock', email, role }, profile: { ...state.profile, email }, guestEmail: email })),
      loginWithApiSession: (session) => {
        setApiAccessToken(session.accessToken);
        set((state) => {
          const sameUser = state.session?.mode === 'api' && state.session.userId === session.userId;
          return {
            session: { mode: 'api', userId: session.userId, email: session.email, role: session.role, accessToken: session.accessToken, refreshToken: session.refreshToken, sessionId: session.sessionId },
            profile: { ...state.profile, ...(sameUser ? {} : EMPTY_PERSONAL_PROFILE), name: session.fullName, email: session.email },
            guestName: sameUser ? state.guestName : session.fullName,
            guestEmail: sameUser ? state.guestEmail : session.email,
            guestPhone: sameUser ? state.guestPhone : '',
            guestConfirmedKey: sameUser ? state.guestConfirmedKey : '',
            serverBooking: sameUser ? state.serverBooking : null,
            checkIn: sameUser ? state.checkIn : '',
            checkOut: sameUser ? state.checkOut : '',
            staySelection: sameUser ? state.staySelection : null,
            selectedRoomId: sameUser ? state.selectedRoomId : '',
            selectedRoomPrice: sameUser ? state.selectedRoomPrice : null,
            voucher: sameUser ? state.voucher : '',
            aiMessages: sameUser ? state.aiMessages : [],
            aiConversationId: sameUser ? state.aiConversationId : '',
            aiGuestSessionId: sameUser ? state.aiGuestSessionId : '',
            aiConsentToSave: sameUser ? state.aiConsentToSave : false,
          };
        });
      },
      logout: () => {
        const oldSession = get().session;
        if (oldSession?.mode === 'api' && oldSession.role === 'HOTEL_OWNER') {
          void AsyncStorage.removeItem(ownerHotelDraftKey(oldSession.userId, oldSession.sessionId));
        }
        setApiAccessToken();
        set((state) => ({ session: null, serverBooking: null, checkIn: '', checkOut: '', staySelection: null, selectedRoomId: '', selectedRoomPrice: null, guestName: '', guestEmail: '', guestPhone: '', guestConfirmedKey: '', specialRequest: '', voucher: '', aiMessages: [], aiConversationId: '', aiGuestSessionId: '', aiConsentToSave: false, profile: { ...state.profile, ...EMPTY_PERSONAL_PROFILE, name: '', email: '' } }));
      },
      updateProfile: (patch) =>
        set((state) => {
          return { profile: { ...state.profile, ...patch } };
        }),
      setSearch: (patch) => set((state) => {
        // Search filters cannot silently turn unconfirmed dates into a booking stay.
        const { checkIn: _checkIn, checkOut: _checkOut, ...safePatch } = patch;
        const stayChanged = (['checkIn', 'checkOut', 'adults', 'children', 'rooms'] as const)
          .some((key) => patch[key] !== undefined && patch[key] !== state[key]);
        const destinationChanged = patch.destination !== undefined && patch.destination !== state.destination;
        return stayChanged || destinationChanged
          ? { ...safePatch, selectedRoomId: '', selectedRoomPrice: null, guestConfirmedKey: '' }
          : safePatch;
      }),
      confirmStay: (checkIn, checkOut, hotelId) => {
        if (!validStayDates(checkIn, checkOut)) return false;
        set((state) => ({
          checkIn,
          checkOut,
          staySelection: { source: hotelId ? 'hotel' : 'search', hotelId: hotelId ?? null, confirmedAt: Date.now() },
          selectedHotelId: hotelId ?? state.selectedHotelId,
          selectedRoomId: hotelId && state.selectedHotelId === hotelId ? state.selectedRoomId : '',
          selectedRoomPrice: null,
          guestConfirmedKey: '',
        }));
        return true;
      },
      setFilters: (patch) => set((state) => ({ filters: { ...state.filters, ...patch } })),
      resetFilters: () => set({ filters: CLEAR_FILTERS }),
      setSort: (sort) => set({ sort }),
      toggleFavorite: (hotelId) => set((state) => ({ favorites: state.favorites.includes(hotelId) ? state.favorites.filter((id) => id !== hotelId) : [...state.favorites, hotelId] })),
      removeComparedHotels: (hotelIds) =>
        set((state) => ({ compare: state.compare.filter((id) => !hotelIds.includes(id)) })),
      toggleCompare: (hotelId) => set((state) => ({ compare: state.compare.includes(hotelId) ? state.compare.filter((id) => id !== hotelId) : state.compare.length < 4 ? [...state.compare, hotelId] : state.compare })),
      selectHotel: (hotelId, inheritSearch = false) => set((state) => {
        const keepStay = confirmedStayForHotel(state.staySelection, state.checkIn, state.checkOut, state.selectedHotelId, hotelId)
          || (inheritSearch && state.staySelection?.source === 'search' && validStayDates(state.checkIn, state.checkOut));
        return {
          selectedHotelId: hotelId, selectedRoom: '', selectedRoomId: '', selectedRoomPrice: null,
          voucher: hotelId === state.selectedHotelId ? state.voucher : '',
          guestConfirmedKey: '',
          ...(keepStay ? {} : { checkIn: '', checkOut: '', staySelection: null }),
        };
      }),
      selectRoom: (room, roomId = '', price) => set((state) => ({
        selectedRoom: room,
        selectedRoomId: roomId,
        selectedRoomPrice: price ?? null,
        selectedBookingId: null,
        guestConfirmedKey: roomId === state.selectedRoomId ? state.guestConfirmedKey : '',
      })),
      setBookingDraft: (patch) => set(patch),
      confirmGuestDetails: (guest) => set((state) => ({ ...guest, guestConfirmedKey: guestContextKey(state.selectedRoomId, state.checkIn, state.checkOut, state.adults, state.children, state.rooms, state.staySelection) })),
      recordBooking: (booking) => set((state) => ({
        bookings: [booking, ...state.bookings.filter((item) => item.id !== booking.id)],
        selectedBookingId: booking.id,
      })),
      createBooking: () => {
        const state = get();
        const basePrice = state.selectedRoomPrice ?? 0;
        const quote = calculateBookingQuote(basePrice, state.checkIn, state.checkOut, state.rooms, state.voucher);
        if (quote.nights < 1) return '';
        if (basePrice <= 0) return '';
        const existing = state.bookings.find((booking) => booking.id === state.selectedBookingId && booking.status === 'CONFIRMED' && booking.hotelId === state.selectedHotelId && booking.checkIn === state.checkIn && booking.checkOut === state.checkOut && booking.room === state.selectedRoom && booking.amount === quote.total);
        if (existing) return existing.id;
        const id = `BT-${Date.now().toString(36).toUpperCase()}`;
        const booking: MockBooking = { id, hotelId: state.selectedHotelId, checkIn: state.checkIn, checkOut: state.checkOut, guests: state.adults + state.children, room: state.selectedRoom, amount: quote.total, status: 'CONFIRMED' };
        set({ bookings: [booking, ...state.bookings], selectedBookingId: id });
        return id;
      },
      updateBooking: (id, status) => set((state) => ({ bookings: state.bookings.map((booking) => (booking.id === id && ALLOWED_BOOKING_TRANSITIONS[booking.status].includes(status) ? { ...booking, status } : booking)) })),
      setNotificationSettings: (patch) => set((state) => ({ notificationSettings: { ...state.notificationSettings, ...patch } })),
      addAiMessage: (text, mine) => set((state) => ({ aiMessages: [...state.aiMessages, { id: `${Date.now()}-${state.aiMessages.length}`, text, mine }] })),
      setAiConversation: (aiConversationId, guestSessionId) => set({ aiConversationId, aiGuestSessionId: guestSessionId ?? '' }),
      setAiConsentToSave: (aiConsentToSave) => set({ aiConsentToSave }),
      setTripBudget: (value) => set({ tripBudget: value }),
      setTravelPlanCreated: (value) => set({ travelPlanCreated: value }),
      addPackingItem: (label) => set((state) => ({ packingItems: [...state.packingItems, { id: `packing-${Date.now()}`, label, checked: false }] })),
      togglePackingItem: (id) => set((state) => ({ packingItems: state.packingItems.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)) })),
      removePackingItem: (id) => set((state) => ({ packingItems: state.packingItems.filter((item) => item.id !== id) })),
      addReview: (review) => set((state) => ({ reviews: [...state.reviews.filter((item) => item.bookingId !== review.bookingId), review] })),
      removeReview: (bookingId) => set((state) => ({ reviews: state.reviews.filter((review) => review.bookingId !== bookingId) })),
    }),
    {
      name: 'booking-travel-user-mock-v1',
      storage: createJSONStorage(() => storage),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<TravelerState> | undefined;
        const oldProfile = persisted?.profile;
        const restoredStay = Boolean(persisted?.staySelection && validStayDates(persisted.checkIn ?? '', persisted.checkOut ?? ''));
        return {
          ...currentState,
          ...persisted,
          compare: [...new Set(persisted?.compare ?? [])]
            .filter((id) => id !== 'blue-horizon' && id !== 'an-thu')
            .slice(0, 4),
          checkIn: restoredStay ? persisted!.checkIn! : '',
          checkOut: restoredStay ? persisted!.checkOut! : '',
          staySelection: restoredStay ? persisted!.staySelection! : null,
          selectedRoomId: restoredStay ? persisted?.selectedRoomId ?? '' : '',
          selectedRoomPrice: restoredStay ? persisted?.selectedRoomPrice ?? null : null,
          guestConfirmedKey: '',
          guestName: persisted?.session?.mode === 'api' ? oldProfile?.name ?? '' : persisted?.guestName ?? currentState.guestName,
          guestEmail: persisted?.session?.mode === 'api' ? oldProfile?.email ?? '' : persisted?.guestEmail ?? currentState.guestEmail,
          voucher: persisted?.session?.mode === 'api' ? '' : persisted?.voucher ?? currentState.voucher,
          profile: {
            ...currentState.profile,
            ...oldProfile,
            name: oldProfile?.name ?? currentState.profile.name,
            email: oldProfile?.email ?? currentState.profile.email,
            phone: oldProfile?.phone ?? '',
            avatarUrl: oldProfile?.avatarUrl ?? '',
            dateOfBirth: oldProfile?.dateOfBirth ?? '',
            gender: oldProfile?.gender ?? null,
            nationality: oldProfile?.nationality ?? '',
            address: oldProfile?.address ?? '',
            createdAt: oldProfile?.createdAt ?? '',
            emailVerified: oldProfile?.emailVerified ?? false,
            phoneVerified: oldProfile?.phoneVerified ?? false,
          },
        };
      },
      onRehydrateStorage: () => (state) => {
        setApiAccessToken(state?.session?.mode === 'api' ? state.session.accessToken : undefined);
      },
      partialize: (state) => ({ guestDisplayPreferences: state.guestDisplayPreferences, session: state.session, profile: state.profile, destination: state.destination, checkIn: state.checkIn, checkOut: state.checkOut, staySelection: state.staySelection, adults: state.adults, children: state.children, rooms: state.rooms, filters: state.filters, sort: state.sort, favorites: state.favorites, compare: state.compare, selectedHotelId: state.selectedHotelId, selectedRoom: state.selectedRoom, selectedRoomId: state.selectedRoomId, selectedRoomPrice: state.selectedRoomPrice, guestName: state.guestName, guestEmail: state.guestEmail, guestPhone: state.guestPhone, specialRequest: state.specialRequest, voucher: state.voucher, paymentMethod: state.paymentMethod, selectedBookingId: state.selectedBookingId, serverBooking: state.serverBooking, bookings: state.bookings, notificationSettings: state.notificationSettings, aiMessages: state.aiMessages, aiConversationId: state.aiConversationId, aiGuestSessionId: state.aiGuestSessionId, aiConsentToSave: state.aiConsentToSave, tripBudget: state.tripBudget, travelPlanCreated: state.travelPlanCreated, packingItems: state.packingItems, reviews: state.reviews }),
    },
  ),
);

let sessionRefresh: { token: string; promise: Promise<string | undefined> } | undefined;

export async function refreshApiSession() {
  const session = useTravelerStore.getState().session;
  if (session?.mode !== 'api') return undefined;
  if (sessionRefresh?.token === session.refreshToken) return sessionRefresh.promise;

  const promise = rotateApiSession(session).finally(() => {
    if (sessionRefresh?.promise === promise) sessionRefresh = undefined;
  });
  sessionRefresh = { token: session.refreshToken, promise };
  return promise;
}

async function rotateApiSession(session: Extract<NonNullable<TravelerState['session']>, { mode: 'api' }>) {
  try {
    const refreshed = await authApi.refresh(session.refreshToken);
    const current = useTravelerStore.getState().session;
    if (current?.mode !== 'api' || current.sessionId !== session.sessionId || current.refreshToken !== session.refreshToken || refreshed.user.id !== session.userId) return undefined;

    useTravelerStore.getState().loginWithApiSession({
      userId: refreshed.user.id,
      email: refreshed.user.email ?? session.email,
      fullName: refreshed.user.fullName,
      role: refreshed.user.role,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      sessionId: refreshed.sessionId,
    });
    return refreshed.accessToken;
  } catch (error) {
    const current = useTravelerStore.getState().session;
    if (
      current?.mode === 'api' &&
      current.sessionId === session.sessionId &&
      current.refreshToken === session.refreshToken &&
      isAxiosError(error) &&
      [400, 401, 403].includes(error.response?.status ?? 0)
    ) useTravelerStore.getState().logout();
    return undefined;
  }
}

setApiRefreshHandler(refreshApiSession);
