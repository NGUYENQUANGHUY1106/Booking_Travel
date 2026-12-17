import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery } from "@tanstack/react-query";

import { apiClient } from "@/services/api-client";
import { absoluteMediaUrl } from "@/services/media-url";
import { validStaySearch } from "./hotel-discovery";
import { hotelSnapshotKey, makeSnapshot } from "./hotel-snapshot";
import { todayInVietnam } from './stay-dates';
import type { HotelMapBounds } from './hotel-map';

export type PublicAccommodationType =
  "HOTEL" | "RESORT" | "APARTMENT" | "VILLA" | "HOMESTAY" | "HOSTEL";

export type PublicHotel = {
  id: string;
  name: string;
  addressLine: string | null;
  city: string | null;
  province: string | null;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  coverImageUrl: string | null;
  accommodationType: PublicAccommodationType | null;
  starRating: number;
  roomCount: number;
  minPricePerNight: string | null;
  stayNights?: number;
  stayPriceFrom?: string | null;
  freeCancellation: boolean;
  reviewScore: number | null;
  reviewCount: number;
  currency: string | null;
  createdAt: string;
  updatedAt: string;
  amenities: { id: string; name: string }[];
  gallery?: { id: string; url: string; sortOrder: number; isCover: boolean }[];
  distanceMeters?: number | null;
};

export type ComparisonHotel = Pick<
  PublicHotel,
  'id' | 'name' | 'coverImageUrl' | 'starRating' | 'reviewScore' | 'reviewCount' |
  'amenities' | 'freeCancellation' | 'currency'
> & {
  address: string;
  cancellationPolicy: string | null;
  available: boolean | null;
  price: string | null;
};

export type ComparisonStay = {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
};

export function useHotelComparison(hotelIds: string[], stay?: ComparisonStay) {
  return useQuery({
    queryKey: ['hotel-comparison', hotelIds, stay],
    queryFn: async () =>
      (await apiClient.get<{ hotels: ComparisonHotel[]; unavailableIds: string[] }>(
        '/hotels/compare',
        { params: { hotelIds: hotelIds.join(','), ...stay } },
      )).data,
    enabled: hotelIds.length >= 2,
  });
}

export type PublicHotelRoom = {
  id: string;
  hotelId: string;
  name: string;
  type: string;
  description: string | null;
  capacityAdults: number;
  capacityChildren: number;
  bedInfo: string;
  areaM2: string | null;
  quantity: number;
  basePrice: string;
  currency: string;
  amenities: string[];
  gallery: { id: string; url: string; sortOrder: number; isCover: boolean }[];
};

export type PublicRoom = PublicHotelRoom & {
  amenityLabels?: string[];
  images: { id: string; url: string; sortOrder: number; isCover: boolean }[];
};

export type PublicRoomAvailability = {
  roomId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  requestedQty: number;
  availableQty: number;
  canBook: boolean;
  capacityFits: boolean;
  checkedAt: string;
  availabilityByDate: { date: string; availableQty: number; bookedQty: number; blockedQty: number; sellableQty: number; oversold: boolean }[];
  rateSummary: { minPricePerNight: string; totalRoomAmount: string; currency: string };
  nightlyRates: { date: string; price: string; source: string }[];
};

export function usePublicRoomAvailability(
  roomId: string,
  checkIn: string,
  checkOut: string,
  quantity = 1,
  adults = 1,
  children = 0,
) {
  const today = todayInVietnam();
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(checkIn) &&
    /^\d{4}-\d{2}-\d{2}$/.test(checkOut) &&
    checkIn >= today &&
    checkOut > checkIn;
  return useQuery({
    queryKey: ['public-room-availability', roomId, checkIn, checkOut, quantity, adults, children],
    queryFn: async () =>
      (
        await apiClient.get<PublicRoomAvailability>(`/rooms/${roomId}/availability`, {
          params: { checkIn, checkOut, quantity, adults, children },
        })
      ).data,
    enabled: Boolean(roomId && valid),
    staleTime: 10_000,
  });
}

export type PublicRoomPricing = {
  roomId: string;
  checkIn: string;
  checkOut: string;
  currency: string;
  basePrice: string;
  minPricePerNight: string;
  nights: { date: string; price: string; source: string; ruleId: string | null }[];
  totalAmount: string;
};

export function usePublicRoomPricing(roomId?: string, checkIn?: string, checkOut?: string, roomCount = 1) {
  const valid = Boolean(roomId && checkIn && checkOut && /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && checkOut > checkIn);
  return useQuery({
    queryKey: ['public-room-pricing', roomId, checkIn, checkOut, roomCount],
    queryFn: async () => (await apiClient.get<PublicRoomPricing>(`/rooms/${roomId}/pricing`, { params: { checkIn, checkOut, roomCount } })).data,
    enabled: valid,
    staleTime: 10_000,
  });
}

export type PublicHotelDetail = PublicHotel & {
  district: string | null;
  ward: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  policy: {
    cancellationPolicy: string | null;
    houseRules: string | null;
  } | null;
  rooms: PublicHotelRoom[];
  reviewSummary: null;
  reviews: [];
};

export type HotelStaySearchResponse = {
  items: PublicHotel[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  criteria: {
    destination: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    rooms: number;
    minPrice: number | null;
    maxPrice: number | null;
    stars: number[];
    minReviewScore: number | null;
    propertyTypes: PublicAccommodationType[];
    amenities: string[];
    freeCancellation: boolean;
    sort: HotelSearchSort;
  };
  facets: {
    price: { min: number | null; max: number | null };
    stars: { value: number; count: number }[];
    propertyTypes: { value: PublicAccommodationType; count: number }[];
    amenities: { name: string; count: number }[];
    freeCancellation: number;
    reviewScoreAvailable: number;
  };
};

export type NearbySearchAnchor =
  | { type: "coordinates"; latitude: number; longitude: number }
  | { type: "landmark"; landmark: string };

export type NearbyHotelSearchResponse = HotelStaySearchResponse & {
  anchor: {
    source: "CURRENT_LOCATION" | "LANDMARK";
    label: string;
    latitude: number;
    longitude: number;
    radiusKm: number;
  };
  criteria: HotelStaySearchResponse["criteria"] & {
    nearbySort: "distance" | "recommended";
  };
};

export type HotelSearchSort =
  "recommended" | "priceAsc" | "priceDesc" | "rating";

export type HotelStaySearchFilters = {
  minPrice: number;
  maxPrice: number;
  stars: number[];
  minReviewScore: number;
  propertyTypes: PublicAccommodationType[];
  amenities: string[];
  freeCancellation: boolean;
};

export type SmartHotelSearchInput = {
  query: string;
  destination?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  rooms?: number;
  limit?: number;
};

export type SmartHotelSearchResponse = {
  status: "RESULTS" | "NEEDS_DESTINATION" | "NEEDS_DATES" | "NO_MATCH" | "UNSUPPORTED_QUERY";
  message: string;
  intent: {
    confidence: number;
    destination: string | null;
    stars: number[];
    minPrice: number | null;
    maxPrice: number | null;
    maxTotalBudget: number | null;
    requestedNights: number | null;
    tripDays: number | null;
    adults: number | null;
    rooms: number | null;
    propertyTypes: PublicAccommodationType[];
    amenities: string[];
    freeCancellation: boolean;
    features: "NEAR_BEACH"[];
  };
  chips: string[];
  destinationSuggestions: string[];
  items: PublicHotel[];
  pagination: { total: number; limit: number };
};

export function useSmartHotelSearch() {
  return useMutation({
    mutationFn: async (input: SmartHotelSearchInput) =>
      (await apiClient.post<SmartHotelSearchResponse>("/ai/smart-search", input)).data,
  });
}

export type TravelAssistantInput = {
  message: string;
  conversationId?: string;
  guestSessionId?: string;
  consentToSave?: boolean;
  context?: {
    destination?: string;
    checkIn?: string;
    checkOut?: string;
    adults?: number;
    children?: number;
    rooms?: number;
    hotelId?: string;
  };
};

export type TravelAssistantResponse = {
  conversationId: string;
  guestSessionId: string | null;
  status: "ANSWER" | "NEEDS_CLARIFICATION" | "NO_MATCH" | "UNSUPPORTED_QUERY";
  answer: string;
  missingFields: string[];
  suggestions: { type: "HOTEL"; hotelId: string }[];
  sources: { type: "HOTEL"; id: string; label: string }[];
  chips: string[];
  destinationSuggestions: string[];
  items: PublicHotel[];
  intent: SmartHotelSearchResponse["intent"] | null;
  provider: {
    mode: "LLM" | "DETERMINISTIC";
    name: string | null;
    model: string | null;
    status: "OK" | "NOT_CONFIGURED" | "FALLBACK";
  };
  dataAsOf: string;
};

export function useTravelAssistant() {
  return useMutation({
    mutationFn: async (input: TravelAssistantInput) =>
      (await apiClient.post<TravelAssistantResponse>("/ai/assistant/messages", input, { timeout: 20_000 })).data,
  });
}

export type HotelMapMarker = {
  id: string;
  name: string;
  latitude: string | null;
  longitude: string | null;
  starRating: number;
  accommodationType: PublicAccommodationType | null;
  minPricePerNight: string | null;
  stayPriceFrom?: string | null;
  currency: string | null;
};

export type HotelMapSearchResponse = {
  items: HotelMapMarker[];
  truncated: boolean;
  criteria: {
    bounds: HotelMapBounds;
    destination: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    rooms: number;
  };
};

export function publicMediaUrl(path: string) {
  return absoluteMediaUrl(path);
}

async function fetchPublicHotels(
  search = "",
  checkIn?: string,
  checkOut?: string,
  rooms?: number,
  adults?: number,
  children?: number,
) {
  const response = await apiClient.get<PublicHotel[]>("/hotels", {
    params: { search: search.trim() || undefined, checkIn, checkOut, rooms, adults, children },
  });
  if (!search.trim() && !checkIn && !checkOut && !rooms && !adults && !children) {
    const key = hotelSnapshotKey(apiClient.defaults.baseURL ?? '');
    void AsyncStorage.setItem(key, JSON.stringify(makeSnapshot(response.data))).catch(() => {
      // Storage can be unavailable. Online discovery should still work.
    });
  }
  return response.data;
}

export function usePublicHotelDiscovery(
  search = "",
  checkIn?: string,
  checkOut?: string,
  rooms?: number,
  adults?: number,
  children?: number,
) {
  const today = todayInVietnam();
  const validStay = !checkIn && !checkOut || Boolean(checkIn && checkOut && checkIn >= today && checkOut > checkIn);
  return useQuery({
    queryKey: [
      "public-hotel-discovery",
      search.trim().toLocaleLowerCase("vi-VN"),
      checkIn,
      checkOut,
      rooms,
      adults,
      children,
    ],
    queryFn: () => fetchPublicHotels(search, checkIn, checkOut, rooms, adults, children),
    enabled: validStay,
    staleTime: 30_000,
    refetchOnMount: "always",
  });
}

export function useHotelStaySearch(
  destination: string,
  checkIn: string,
  checkOut: string,
  adults: number,
  children: number,
  rooms: number,
  page = 1,
  limit = 20,
  filters?: HotelStaySearchFilters,
  sort: string = "recommended",
) {
  const enabled = validStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
  );
  const supportedSort: HotelSearchSort = [
    "priceAsc",
    "priceDesc",
    "rating",
  ].includes(sort)
    ? (sort as HotelSearchSort)
    : "recommended";
  return useQuery({
    queryKey: [
      "hotel-stay-search",
      destination.trim().toLocaleLowerCase("vi-VN"),
      checkIn,
      checkOut,
      adults,
      children,
      rooms,
      page,
      limit,
      filters?.minPrice,
      filters?.maxPrice,
      filters?.stars.join(","),
      filters?.minReviewScore,
      filters?.propertyTypes.join(","),
      filters?.amenities.join(","),
      filters?.freeCancellation,
      supportedSort,
    ],
    queryFn: async () =>
      (
        await apiClient.get<HotelStaySearchResponse>("/hotels/search", {
          params: {
            destination: destination.trim(),
            checkIn,
            checkOut,
            adults,
            children,
            rooms,
            page,
            limit,
            minPrice:
              filters && filters.minPrice > 0 ? filters.minPrice : undefined,
            maxPrice:
              filters && filters.maxPrice < 5000000
                ? filters.maxPrice
                : undefined,
            stars: filters?.stars.length ? filters.stars.join(",") : undefined,
            minReviewScore:
              filters && filters.minReviewScore > 0
                ? filters.minReviewScore
                : undefined,
            propertyTypes: filters?.propertyTypes.length
              ? filters.propertyTypes.join(",")
              : undefined,
            amenities: filters?.amenities.length
              ? filters.amenities.join(",")
              : undefined,
            freeCancellation: filters?.freeCancellation || undefined,
            sort: supportedSort,
          },
        })
      ).data,
    enabled,
    staleTime: 15_000,
  });
}

export function useHotelMapSearch(
  bounds: HotelMapBounds,
  destination: string,
  checkIn: string,
  checkOut: string,
  adults: number,
  children: number,
  rooms: number,
  filters?: HotelStaySearchFilters,
  sort: string = "recommended",
) {
  const enabled = validStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
  );
  const supportedSort: HotelSearchSort = [
    "priceAsc",
    "priceDesc",
    "rating",
  ].includes(sort)
    ? (sort as HotelSearchSort)
    : "recommended";
  return useQuery({
    queryKey: [
      "hotel-map-search",
      bounds.northEast.latitude,
      bounds.northEast.longitude,
      bounds.southWest.latitude,
      bounds.southWest.longitude,
      destination.trim().toLocaleLowerCase("vi-VN"),
      checkIn,
      checkOut,
      adults,
      children,
      rooms,
      filters?.minPrice,
      filters?.maxPrice,
      filters?.stars.join(","),
      filters?.minReviewScore,
      filters?.propertyTypes.join(","),
      filters?.amenities.join(","),
      filters?.freeCancellation,
      supportedSort,
    ],
    queryFn: async () =>
      (
        await apiClient.get<HotelMapSearchResponse>("/hotels/map/search", {
          params: {
            northEastLatitude: bounds.northEast.latitude,
            northEastLongitude: bounds.northEast.longitude,
            southWestLatitude: bounds.southWest.latitude,
            southWestLongitude: bounds.southWest.longitude,
            destination: destination.trim(),
            checkIn,
            checkOut,
            adults,
            children,
            rooms,
            minPrice:
              filters && filters.minPrice > 0 ? filters.minPrice : undefined,
            maxPrice:
              filters && filters.maxPrice < 5000000
                ? filters.maxPrice
                : undefined,
            stars: filters?.stars.length ? filters.stars.join(",") : undefined,
            minReviewScore:
              filters && filters.minReviewScore > 0
                ? filters.minReviewScore
                : undefined,
            propertyTypes: filters?.propertyTypes.length
              ? filters.propertyTypes.join(",")
              : undefined,
            amenities: filters?.amenities.length
              ? filters.amenities.join(",")
              : undefined,
            freeCancellation: filters?.freeCancellation || undefined,
            sort: supportedSort,
            limit: 50,
          },
        })
      ).data,
    enabled,
    staleTime: 15_000,
  });
}

export function useNearbyHotelSearch(
  anchor: NearbySearchAnchor | null,
  radiusKm: number,
  checkIn: string,
  checkOut: string,
  adults: number,
  children: number,
  rooms: number,
  filters?: HotelStaySearchFilters,
  nearbySort: "distance" | "recommended" = "distance",
) {
  const enabled = Boolean(
    anchor &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkIn) &&
      /^\d{4}-\d{2}-\d{2}$/.test(checkOut) &&
      checkOut > checkIn &&
      (anchor.type === "coordinates" || anchor.landmark.trim()),
  );
  return useQuery({
    queryKey: [
      "nearby-hotel-search",
      anchor,
      radiusKm,
      checkIn,
      checkOut,
      adults,
      children,
      rooms,
      filters,
      nearbySort,
    ],
    queryFn: async () =>
      (
        await apiClient.get<NearbyHotelSearchResponse>("/hotels/nearby", {
          params: {
            latitude:
              anchor?.type === "coordinates" ? anchor.latitude : undefined,
            longitude:
              anchor?.type === "coordinates" ? anchor.longitude : undefined,
            landmark:
              anchor?.type === "landmark" ? anchor.landmark.trim() : undefined,
            radiusKm,
            checkIn,
            checkOut,
            adults,
            children,
            rooms,
            minPrice:
              filters && filters.minPrice > 0 ? filters.minPrice : undefined,
            maxPrice:
              filters && filters.maxPrice < 5000000
                ? filters.maxPrice
                : undefined,
            stars: filters?.stars.length ? filters.stars.join(",") : undefined,
            minReviewScore:
              filters && filters.minReviewScore > 0
                ? filters.minReviewScore
                : undefined,
            propertyTypes: filters?.propertyTypes.length
              ? filters.propertyTypes.join(",")
              : undefined,
            amenities: filters?.amenities.length
              ? filters.amenities.join(",")
              : undefined,
            freeCancellation: filters?.freeCancellation || undefined,
            nearbySort,
          },
        })
      ).data,
    enabled,
    staleTime: 15_000,
  });
}

export function usePublicHotels(
  destination: string,
  center?: { latitude: number; longitude: number },
  checkIn?: string,
  checkOut?: string,
  rooms?: number,
  adults?: number,
  children?: number,
) {
  return useQuery({
    queryKey: [
      "public-hotels",
      destination,
      center?.latitude,
      center?.longitude,
      checkIn,
      checkOut,
      rooms,
      adults,
      children,
    ],
    queryFn: async () =>
      (
        await apiClient.get<PublicHotel[]>("/hotels", {
          params: {
            search: destination.trim() || undefined,
            latitude: center?.latitude,
            longitude: center?.longitude,
            radiusKm: center ? 25 : undefined,
            checkIn,
            checkOut,
            rooms,
            adults,
            children,
          },
        })
      ).data.filter(
        (hotel) => hotel.latitude !== null && hotel.longitude !== null,
      ),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function usePublicHotel(id: string) {
  return useQuery({
    queryKey: ["public-hotel", id],
    queryFn: async () =>
      (await apiClient.get<PublicHotelDetail>(`/hotels/${id}`)).data,
    enabled: Boolean(id),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}
