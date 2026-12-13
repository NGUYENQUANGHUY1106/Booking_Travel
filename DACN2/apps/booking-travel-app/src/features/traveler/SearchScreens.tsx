import { ControlPressable } from "@/components/control";
import { breakpoint, color, radius, semantic, space, touchTarget, typography } from "@/theme";
import { useTrackTravelHistory } from './travel-history';
import { useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { ActivityIndicator } from '@/components/feedback';
import {
  Image,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from "react-native";

import { validStaySearch, groupHotelDestinations } from "./hotel-discovery";
import { PublicHotelCard } from "./PublicHotelCard";
import { PublicHotelMap } from "./PublicHotelMap";
import {
  publicMediaUrl,
  useHotelMapSearch,
  useHotelStaySearch,
  usePublicHotel,
  useNearbyHotelSearch,
  usePublicHotelDiscovery,
  type HotelStaySearchFilters,
} from "./public-hotels";
import { DEFAULT_VIETNAM_MAP_BOUNDS, type HotelMapBounds } from "./hotel-map";

import {
  ACCOMMODATION_LABELS,
  AMENITIES,
  ROOM_AMENITIES,
  currency,
  dateLabel,
  type AccommodationType,
  type Amenity,
  nights,
} from "./data";
import { useTravelerStore, type SearchFilters, type SortKey } from "./store";
import { todayInVietnam } from './stay-dates';
import { HotelComparisonShortcut } from "./HotelComparisonControls";
import { confirmedSearchStay, confirmedStayForHotel, validStayDates } from './stay-context';
import { colors } from "./theme";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  FigmaIcon,
  SectionTitle,
  T,
  TravelerScaffold,
  go,
} from "./ui";
import { BookingLine } from "./booking-ui";

export type SearchScreenId =
  | "search-entry"
  | "destination"
  | "dates"
  | "guests"
  | "results"
  | "filters"
  | "sort"
  | "map"
  | "map-preview"
  | "accommodation"
  | "amenities"
  | "no-results"
  | "nearby";

const TYPES = Object.keys(ACCOMMODATION_LABELS) as AccommodationType[];
const TYPE_ICONS: Record<AccommodationType, number> = {
  HOTEL: require("./assets/e5e2d.svg"),
  RESORT: require("./assets/0e966.svg"),
  APARTMENT: require("./assets/cf9b6.svg"),
  VILLA: require("./assets/e55c6.svg"),
  HOMESTAY: require("./assets/845f2.svg"),
  HOSTEL: require("./assets/b1b25.svg"),
};
const SORT_OPTIONS: { value: SortKey; label: string; detail?: string }[] = [
  {
    value: "recommended",
    label: "Đề xuất cho bạn",
    detail: "Dựa trên mức độ phù hợp, đánh giá và giá.",
  },
  { value: "priceAsc", label: "Giá: thấp đến cao" },
  { value: "priceDesc", label: "Giá: cao đến thấp" },
  { value: "rating", label: "Hạng sao: cao đến thấp" },
];

function apiFilters(filters: SearchFilters): HotelStaySearchFilters {
  return {
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    stars: filters.stars,
    minReviewScore: filters.minRating,
    propertyTypes: filters.types,
    amenities: filters.amenities,
    freeCancellation: filters.freeCancellation,
  };
}

function activeFilterCount(filters: SearchFilters): number {
  return (
    Number(filters.minPrice > 0 || filters.maxPrice < 5000000) +
    Number(filters.stars.length > 0) +
    Number(filters.minRating > 0) +
    filters.amenities.length +
    Number(filters.freeCancellation) +
    Number(filters.types.length > 0)
  );
}

function PriceRangeSlider({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  const [width, setWidth] = useState(300);
  const activeThumb = useRef<"min" | "max">("min");
  const left = Math.max(0, Math.min(width, (min / 5000000) * width));
  const right = Math.max(0, Math.min(width, (max / 5000000) * width));
  const valueAt = (event: GestureResponderEvent) =>
    Math.max(
      0,
      Math.min(
        5000000,
        Math.round(((event.nativeEvent.locationX / width) * 5000000) / 50000) *
          50000,
      ),
    );
  const change = (event: GestureResponderEvent) => {
    const value = valueAt(event);
    onChange(
      activeThumb.current === "min" ? Math.min(value, max) : min,
      activeThumb.current === "max" ? Math.max(value, min) : max,
    );
  };

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        activeThumb.current =
          Math.abs(event.nativeEvent.locationX - left) <=
          Math.abs(event.nativeEvent.locationX - right)
            ? "min"
            : "max";
        change(event);
      }}
      onResponderMove={change}
      style={{ height: 42, justifyContent: "center", marginHorizontal: 15 }}
    >
      <View
        pointerEvents="none"
        style={{ height: 5, backgroundColor: colors.line, borderRadius: 3 }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left,
          width: Math.max(0, right - left),
          height: 5,
          backgroundColor: colors.primary,
          borderRadius: 3,
        }}
      />
      {[left, right].map((position, index) => (
        <View
          key={index}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: position - 10,
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 3,
            borderColor: colors.primary,
            backgroundColor: colors.white,
          }}
        />
      ))}
    </View>
  );
}

function StaySummary({ onPress }: { onPress?: () => void }) {
  const { destination, checkIn, checkOut, staySelection, adults, children, rooms } =
    useTravelerStore();
  return (
    <Card
      onPress={onPress}
      style={{ backgroundColor: colors.primaryLight, padding: space.lg, gap: space.xs, borderLeftWidth: 2, borderLeftColor: color.accent }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <T weight="semibold" style={{ fontSize: 16 }}>
          {destination || "Chọn điểm đến"}
        </T>
        <T localized weight="semibold" style={{ color: colors.primary, fontSize: 13 }}>
          Sửa
        </T>
      </View>
      <T style={{ color: colors.muted, fontSize: 12 }}>
        {confirmedSearchStay(staySelection, checkIn, checkOut) ? `${dateLabel(checkIn)}–${dateLabel(checkOut)}` : 'Chọn ngày lưu trú'} · {adults + children} khách ·{" "}
        {rooms} phòng
      </T>
    </Card>
  );
}

function TypeGrid({
  selected,
  toggle,
  preview = false,
}: {
  selected: AccommodationType[];
  toggle: (type: AccommodationType) => void;
  preview?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {TYPES.slice(0, preview ? 2 : 6).map((type) => (
        <ControlPressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected.includes(type) }}
          key={type}
          onPress={() => toggle(type)}
          style={{
            width: "48%",
            minHeight: 80,
            padding: space.sm,
            backgroundColor: selected.includes(type)
              ? colors.primaryLight
              : colors.white,
            borderWidth: 1,
            borderColor: selected.includes(type) ? colors.primary : colors.line,
            borderRadius: radius.lg,
            alignItems: "center",
            justifyContent: "center",
            gap: space.xs,
          }}
        >
          <FigmaIcon source={TYPE_ICONS[type]} size={28} />
          <T
            weight="semibold"
            style={{
              color: selected.includes(type) ? colors.primary : colors.ink,
              fontSize: 14,
            }}
          >
            {ACCOMMODATION_LABELS[type]}
          </T>
        </ControlPressable>
      ))}
    </View>
  );
}

function AmenityChips({
  selected,
  toggle,
  limit = 6,
}: {
  selected: string[];
  toggle: (value: Amenity) => void;
  limit?: number;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {AMENITIES.slice(0, limit).map((amenity) => (
        <Chip
          key={amenity}
          label={amenity}
          onPress={() => toggle(amenity)}
          selected={selected.includes(amenity)}
        />
      ))}
    </View>
  );
}

function SearchEntryScreen() {
  const {
    destination,
    checkIn,
    checkOut,
    staySelection,
    adults,
    children,
    rooms,
    filters,
    sort,
    setFilters,
  } = useTravelerStore();
  const hasStay = confirmedSearchStay(staySelection, checkIn, checkOut);
  const hotelsQuery = useHotelStaySearch(
    destination,
    hasStay ? checkIn : '',
    hasStay ? checkOut : '',
    adults,
    children,
    rooms,
    1,
    20,
    apiFilters(filters),
    sort,
  );
  const discovery = usePublicHotelDiscovery(destination);
  const toggleType = (type: AccommodationType) =>
    setFilters({
      types: filters.types.includes(type)
        ? filters.types.filter((item) => item !== type)
        : [...filters.types, type],
    });
  const toggleAmenity = (amenity: Amenity) =>
    setFilters({
      amenities: filters.amenities.includes(amenity)
        ? filters.amenities.filter((item) => item !== amenity)
        : [...filters.amenities, amenity],
    });
  const suggestions = hasStay ? hotelsQuery.data?.items ?? [] : discovery.data ?? [];
  const count = hasStay ? hotelsQuery.data?.pagination.total ?? 0 : discovery.data?.length ?? 0;
  return (
    <TravelerScaffold editorial
      title="Tìm khách sạn"
      footer={
        <Button label={hasStay ? `Tìm ${count} chỗ nghỉ` : 'Chọn ngày để tìm phòng'} onPress={() => go(hasStay ? "results" : "dates")} />
      }
    >
      <StaySummary onPress={() => go("destination")} />
      <Button label="Lịch sử hoạt động" compact secondary onPress={() => go("travel-history")} />
      <Card
        onPress={() => go("ai-search")}
        style={{ backgroundColor: colors.violetLight }}
      >
        <T style={{ fontSize: 14 }}>Để AI gợi ý nơi ở hợp với bạn</T>
      </Card>
      <Card
        onPress={() => go("nearby")}
        style={{ backgroundColor: semantic.info.surface, borderColor: color.border, borderWidth: 1 }}
      >
        <T weight="semibold" style={{ color: color.info }}>
          Tìm khách sạn gần tôi / gần điểm mốc
        </T>
        <T style={{ color: color.muted, fontSize: 12 }}>
          Tìm theo khoảng cách thực tế từ vị trí hoặc địa danh bạn chọn.
        </T>
      </Card>
      <SectionTitle
        title="Chọn loại chỗ ở"
        action="Xem tất cả →"
        onPress={() => go("accommodation")}
      />
      <TypeGrid preview selected={filters.types} toggle={toggleType} />
      <SectionTitle
        title="Tiện ích nổi bật"
        action="Xem tất cả →"
        onPress={() => go("amenities")}
      />
      <AmenityChips selected={filters.amenities} toggle={toggleAmenity} />
      <Card
        onPress={() => go("amenities")}
        style={{ borderWidth: 1, borderColor: colors.line }}
      >
        <T weight="semibold">Tiện nghi phòng</T>
        <T style={{ color: colors.muted, fontSize: 12 }}>
          Ban công · Bồn tắm · View biển
        </T>
      </Card>
      <Card onPress={() => go("filters")}>
        <T weight="semibold">
          Bộ lọc đang áp dụng · {activeFilterCount(filters)}
        </T>
        <T style={{ color: colors.muted, fontSize: 12 }}>
          {filters.amenities.join(" · ") || "Chọn bộ lọc phù hợp"}
        </T>
      </Card>
      <SectionTitle title="Gợi ý chỗ nghỉ" />
      {hotelsQuery.isFetching ? (
        <ActivityIndicator color={colors.primary} />
      ) : null}
      {hotelsQuery.isError ? (
        <EmptyState
          action="Thử lại"
          detail="Không thể tải khách sạn từ máy chủ."
          onPress={() => void hotelsQuery.refetch()}
          title="Lỗi tải dữ liệu"
        />
      ) : null}
      {suggestions[0] ? <PublicHotelCard hotel={suggestions[0]} fromSearch={hasStay} /> : null}
    </TravelerScaffold>
  );
}

function DestinationScreen() {
  const destination = useTravelerStore((state) => state.destination);
  const setSearch = useTravelerStore((state) => state.setSearch);
  const [query, setQuery] = useState(destination);
  const filters = useTravelerStore((state) => state.filters);
  const hotelsQuery = usePublicHotelDiscovery();
  const suggestions = groupHotelDestinations(hotelsQuery.data ?? [])
    .map((item) => item.name)
    .filter((item) =>
      item
        .toLocaleLowerCase("vi-VN")
        .includes(query.toLocaleLowerCase("vi-VN")),
    );
  return (
    <TravelerScaffold editorial
      title="Chọn điểm đến"
      back
      footer={
        <Button
          label="Tiếp tục: chọn ngày"
          onPress={() => {
            setSearch({ destination: query.trim() || destination });
            go("dates");
          }}
        />
      }
    >
      <Field
        label="Điểm đến"
        onChangeText={setQuery}
        placeholder="Bạn muốn đi đâu?"
        value={query}
      />
      {activeFilterCount(filters) ? (
        <Card style={{ borderWidth: 1, borderColor: color.border }}>
          <T weight="semibold">Bộ lọc đang áp dụng · {activeFilterCount(filters)}</T>
        </Card>
      ) : null}
      <SectionTitle title="Điểm đến gợi ý" />
      {hotelsQuery.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : null}
      {hotelsQuery.isError ? (
        <EmptyState
          action="Thử lại"
          detail="Không thể tải điểm đến từ máy chủ."
          onPress={() => void hotelsQuery.refetch()}
          title="Lỗi tải dữ liệu"
        />
      ) : null}
      {suggestions.map((item) => (
        <Card
          key={item}
          onPress={() => {
            setQuery(item);
            setSearch({ destination: item });
          }}
        >
          <T weight="semibold">{item}</T>
        </Card>
      ))}
      {!hotelsQuery.isPending && !hotelsQuery.isError && !suggestions.length ? (
        <EmptyState
          detail="Cơ sở dữ liệu chưa có khách sạn công khai tại điểm đến này."
          title="Chưa có điểm đến phù hợp"
        />
      ) : null}
    </TravelerScaffold>
  );
}

function DatesScreen({ hotelId, roomId }: { hotelId?: string; roomId?: string }) {
  const { returnTo, prompt } = useLocalSearchParams<{ returnTo?: string; prompt?: string }>();
  const { checkIn, checkOut, staySelection, selectedHotelId, confirmStay, adults, children, rooms } = useTravelerStore();
  const today = todayInVietnam();
  const existing = hotelId
    ? confirmedStayForHotel(staySelection, checkIn, checkOut, selectedHotelId, hotelId)
    : confirmedSearchStay(staySelection, checkIn, checkOut);
  const [start, setStart] = useState(existing ? checkIn : today);
  const [end, setEnd] = useState(existing ? checkOut : today);
  const [selectionMade, setSelectionMade] = useState(existing);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const [month, setMonth] = useState((existing ? checkIn : today).slice(0, 7));
  const [error, setError] = useState("");
  const [year, monthNumber] = month.split("-").map(Number);
  const days = new Date(year, monthNumber, 0).getDate();
  const leading = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
  const moveMonth = (offset: number) => {
    const next = new Date(year, monthNumber - 1 + offset, 1);
    setMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`,
    );
  };
  const selectDay = (day: number) => {
    const value = `${year}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (value < today)
      return setError("Vui lòng chọn ngày từ hôm nay trở đi.");
    setError("");
    setSelectionMade(true);
    if (!choosingEnd || value <= start) {
      setStart(value);
      setEnd(value);
      setChoosingEnd(true);
    } else {
      setEnd(value);
      setChoosingEnd(false);
    }
  };
  return (
    <TravelerScaffold editorial
      title="Chọn ngày lưu trú"
      back
      footer={
        <Button
          label={hotelId ? roomId ? "Kiểm tra phòng này" : "Xem phòng trống" : "Tiếp tục: số khách"}
          onPress={() => {
            if (!selectionMade || !validStayDates(start, end, today) || !confirmStay(start, end, hotelId))
              return setError("Chọn ngày trả phòng sau ngày nhận phòng, tối đa 366 đêm.");
            if (returnTo === "ai-search") return go("ai-search", typeof prompt === "string" ? { prompt } : undefined);
            if (hotelId && roomId) go("room-detail", { hotelId, roomId });
            else go(hotelId ? "rooms" : "guests", hotelId ? { hotelId } : undefined);
          }}
        />
      }
    >
      <Card>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <ControlPressable accessibilityRole="button"
            accessibilityLabel="Tháng trước"
            onPress={() => moveMonth(-1)}
            style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
          >
            <T style={{ fontSize: 22 }}>‹</T>
          </ControlPressable>
          <T weight="semibold" style={{ fontSize: 16 }}>
            Tháng {monthNumber} / {year}
          </T>
          <ControlPressable accessibilityRole="button"
            accessibilityLabel="Tháng sau"
            onPress={() => moveMonth(1)}
            style={{
              minWidth: 44,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "flex-end",
            }}
          >
            <T style={{ fontSize: 22 }}>›</T>
          </ControlPressable>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => (
            <T key={day} style={{ color: colors.muted, fontSize: 12 }}>
              {day}
            </T>
          ))}
        </View>
      </Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: leading + days }, (_, index) =>
          index < leading ? (
            <View
              key={`empty-${index}`}
              style={{ width: "14.28%", height: 46 }}
            />
          ) : (
            <ControlPressable accessibilityRole="button"
              accessibilityLabel={`Ngày ${index - leading + 1}`}
              key={index}
              onPress={() => selectDay(index - leading + 1)}
              style={{
                width: "14.28%",
                height: 46,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  selectionMade && `${year}-${String(monthNumber).padStart(2, "0")}-${String(index - leading + 1).padStart(2, "0")}` >=
                    start &&
                  `${year}-${String(monthNumber).padStart(2, "0")}-${String(index - leading + 1).padStart(2, "0")}` <=
                    end
                    ? colors.primaryLight
                    : colors.white,
              }}
            >
              <T weight="semibold" style={{ color: colors.ink }}>
                {index - leading + 1}
              </T>
            </ControlPressable>
          ),
        )}
      </View>
      {error ? (
        <T accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </T>
      ) : null}
      <Card>
        <T accessibilityRole="header" localized weight="semibold">Ngày lưu trú</T>
        {hotelId && selectionMade && end > start ? <>
          <BookingLine label="Nhận phòng" value={dateLabel(start)} />
          <BookingLine label="Trả phòng" value={dateLabel(end)} />
          <BookingLine label="Số đêm" value={String(nights(start, end))} />
        </> : <T style={{ color: colors.muted }}>
          {selectionMade && end > start ? `Nhận phòng ${dateLabel(start)} · Trả phòng ${dateLabel(end)} · ${nights(start, end)} đêm` : 'Chạm vào ngày nhận phòng rồi chọn ngày trả phòng.'}
        </T>}
        <T style={{ color: colors.muted }}>{adults} người lớn · {children} trẻ em · {rooms} phòng</T>
      </Card>
    </TravelerScaffold>
  );
}

function GuestsScreen({ hotelId }: { hotelId?: string }) {
  const { adults, children, rooms, checkIn, checkOut, staySelection, selectedHotelId, setSearch } = useTravelerStore();
  const counter = (
    label: string,
    value: number,
    min: number,
    key: "adults" | "children" | "rooms",
  ) => (
    <Card>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <T style={{ color: colors.gray }}>{label}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <ControlPressable accessibilityRole="button"
            accessibilityLabel={`Giảm ${label}`}
            onPress={() => setSearch({ [key]: Math.max(min, value - 1) })}
          >
            <T weight="bold" style={{ fontSize: 20 }}>
              −
            </T>
          </ControlPressable>
          <T weight="semibold">{value}</T>
          <ControlPressable accessibilityRole="button"
            accessibilityLabel={`Tăng ${label}`}
            onPress={() => setSearch({ [key]: Math.min(10, value + 1) })}
          >
            <T weight="bold" style={{ fontSize: 20 }}>
              +
            </T>
          </ControlPressable>
        </View>
      </View>
    </Card>
  );
  return (
    <TravelerScaffold editorial title="Số khách và phòng" back>
      {counter("Người lớn", adults, 1, "adults")}
      {counter("Trẻ em", children, 0, "children")}
      {counter("Số phòng", rooms, 1, "rooms")}
      <Button label={(hotelId ? confirmedStayForHotel(staySelection, checkIn, checkOut, selectedHotelId, hotelId) : confirmedSearchStay(staySelection, checkIn, checkOut)) ? hotelId ? "Xem phòng trống" : "Tìm khách sạn" : "Chọn ngày lưu trú"} onPress={() => (hotelId ? confirmedStayForHotel(staySelection, checkIn, checkOut, selectedHotelId, hotelId) : confirmedSearchStay(staySelection, checkIn, checkOut)) ? go(hotelId ? "rooms" : "results", hotelId ? { hotelId } : undefined) : go("dates", hotelId ? { hotelId } : undefined)} />
    </TravelerScaffold>
  );
}

function ResultsScreen() {
  const { width } = useWindowDimensions();
  const grid = Platform.OS === "web" && width >= breakpoint.desktop;
  const {
    destination,
    checkIn,
    checkOut,
    staySelection,
    adults,
    children,
    rooms,
    filters,
    sort,
    resetFilters,
    setFilters,
  } = useTravelerStore();
  const [page, setPage] = useState(1);
  const valid = confirmedSearchStay(staySelection, checkIn, checkOut) && validStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
  );
  const hotelsQuery = useHotelStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    page,
    20,
    apiFilters(filters),
    sort,
  );
  useTrackTravelHistory(valid && !hotelsQuery.isError && page === 1 ? hotelsQuery.data?.criteria : undefined);
  const results = hotelsQuery.data?.items ?? [];
  const updateResultFilters = (patch: Partial<SearchFilters>) => {
    setPage(1);
    setFilters(patch);
  };
  if (!valid) {
    return (
      <TravelerScaffold editorial title="Kết quả tìm kiếm" back>
        <EmptyState
          action="Chỉnh điều kiện tìm kiếm"
          detail="Hãy chọn điểm đến, ngày trả phòng sau ngày nhận phòng, ít nhất một người lớn và một phòng."
          onPress={() => go("destination")}
          title="Điều kiện lưu trú chưa hợp lệ"
        />
      </TravelerScaffold>
    );
  }
  const active = [
    ...(filters.minPrice > 0 || filters.maxPrice < 5000000
      ? [
          {
            label: `${Math.round(filters.minPrice / 1000)}K–${Math.round((filters.maxPrice / 1000000) * 10) / 10}M`,
            clear: () =>
              updateResultFilters({ minPrice: 0, maxPrice: 5000000 }),
          },
        ]
      : []),
    ...(filters.stars.length
      ? [
          {
            label: `${filters.stars.join("–")} sao`,
            clear: () => updateResultFilters({ stars: [] }),
          },
        ]
      : []),
    ...(filters.minRating > 0
      ? [
          {
            label: `Điểm ${filters.minRating}+`,
            clear: () => updateResultFilters({ minRating: 0 }),
          },
        ]
      : []),
    ...filters.amenities.map((amenity) => ({
      label: amenity,
      clear: () =>
        updateResultFilters({
          amenities: filters.amenities.filter((item) => item !== amenity),
        }),
    })),
    ...(filters.freeCancellation
      ? [
          {
            label: "Miễn phí hủy",
            clear: () => updateResultFilters({ freeCancellation: false }),
          },
        ]
      : []),
    ...filters.types.map((type) => ({
      label: ACCOMMODATION_LABELS[type],
      clear: () =>
        updateResultFilters({
          types: filters.types.filter((item) => item !== type),
        }),
    })),
  ];
  const today = todayInVietnam();
  if (checkIn < today || checkOut <= checkIn) return (
    <TravelerScaffold editorial title="Kết quả tìm kiếm" back wide>
      <EmptyState title="Chọn lại ngày lưu trú" detail="Ngày lưu trú đã qua hoặc chưa hợp lệ." action="Chọn ngày" onPress={() => go("dates")} />
    </TravelerScaffold>
  );
  return (
    <TravelerScaffold editorial title="Kết quả tìm kiếm" back wide>
      <StaySummary onPress={() => go("destination")} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={searchStyles.horizontalStrip}
        contentContainerStyle={searchStyles.filterToolbar}
      >
        <Chip
          label={`Bộ lọc · ${activeFilterCount(filters)}`}
          selected={active.length > 0}
          onPress={() => go("filters")}
        />
        <Chip
          label={
            SORT_OPTIONS.find((item) => item.value === sort)?.label ??
            SORT_OPTIONS[0].label
          }
          onPress={() => go("sort")}
        />
        <Chip label="Bản đồ" onPress={() => go("map")} />
      </ScrollView>
      {active.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={searchStyles.horizontalStrip}
          contentContainerStyle={searchStyles.activeFilters}
        >
          {active.map((item) => (
            <Chip
              key={item.label}
              label={`${item.label}  ×`}
              selected
              onPress={item.clear}
              small
            />
          ))}
        </ScrollView>
      ) : null}
      <HotelComparisonShortcut />
      <View style={searchStyles.resultSummary}>
        <T accessibilityLiveRegion="polite" weight="semibold" style={typography.label}>
          {hotelsQuery.data?.pagination.total ?? 0} chỗ nghỉ phù hợp
        </T>
        <ControlPressable
          accessibilityRole="button"
          style={searchStyles.toolbarAction}
          onPress={() => {
            setPage(1);
            resetFilters();
          }}
        >
          <T localized
            weight="semibold"
            style={{ color: colors.primaryDark, fontSize: 13 }}
          >
            Xóa tất cả
          </T>
        </ControlPressable>
      </View>
      {hotelsQuery.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : null}
      {hotelsQuery.isError ? (
        <EmptyState
          action="Thử lại"
          detail="Không thể lấy danh sách khách sạn từ máy chủ."
          onPress={() => void hotelsQuery.refetch()}
          title="Lỗi tải dữ liệu"
        />
      ) : null}
      {!hotelsQuery.isPending && !hotelsQuery.isError && results.length
        ? <View style={[searchStyles.results, grid && searchStyles.resultsGrid]}>
            {results.map((hotel) => (
              <View key={hotel.id} style={grid && searchStyles.resultColumn}>
                <PublicHotelCard hotel={hotel} fromSearch />
              </View>
            ))}
          </View>
        : null}
      {!hotelsQuery.isPending &&
      !hotelsQuery.isError &&
      (hotelsQuery.data?.pagination.totalPages ?? 0) > 1 ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <ControlPressable
            accessibilityRole="button"
            style={searchStyles.toolbarAction}
            disabled={page <= 1 || hotelsQuery.isFetching}
            onPress={() => setPage((value) => Math.max(1, value - 1))}
          >
            <T style={{ color: page <= 1 ? colors.muted : colors.primary }}>
              ‹ Trang trước
            </T>
          </ControlPressable>
          <T style={{ color: colors.muted }}>
            Trang {page}/{hotelsQuery.data?.pagination.totalPages}
          </T>
          <ControlPressable
            accessibilityRole="button"
            style={searchStyles.toolbarAction}
            disabled={
              page >= (hotelsQuery.data?.pagination.totalPages ?? 1) ||
              hotelsQuery.isFetching
            }
            onPress={() => setPage((value) => value + 1)}
          >
            <T
              style={{
                color:
                  page >= (hotelsQuery.data?.pagination.totalPages ?? 1)
                    ? colors.muted
                    : colors.primary,
              }}
            >
              Trang sau ›
            </T>
          </ControlPressable>
        </View>
      ) : null}
      {!hotelsQuery.isPending && !hotelsQuery.isError && !results.length ? (
        <EmptyState
          action="Điều chỉnh bộ lọc"
          detail="Cơ sở dữ liệu không có khách sạn công khai phù hợp. Thử nới khoảng giá hoặc chọn khu vực khác."
          onPress={() => go("filters")}
          title="Không tìm thấy khách sạn phù hợp"
        />
      ) : null}
    </TravelerScaffold>
  );
}

const searchStyles = {
  results: { gap: space.lg },
  resultsGrid: { flexDirection: "row" as const, flexWrap: "wrap" as const },
  resultColumn: { width: "48.5%" as const, minWidth: 0 },
  resultSummary: { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const, flexWrap: "wrap" as const, columnGap: space.md },
  toolbarAction: { minHeight: touchTarget.standard, justifyContent: "center" as const, paddingHorizontal: space.xs },
  horizontalStrip: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterToolbar: {
    minHeight: 42,
    gap: 8,
    alignItems: "center" as const,
    paddingRight: 4,
  },
  activeFilters: {
    minHeight: 36,
    gap: 6,
    alignItems: "center" as const,
    paddingRight: 4,
  },
};

function FilterScreen() {
  const {
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    filters,
    setFilters,
    resetFilters,
    sort,
  } = useTravelerStore();
  const hotelsQuery = useHotelStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    1,
    20,
    apiFilters(filters),
    sort,
  );
  const [minInput, setMinInput] = useState(String(filters.minPrice));
  const [maxInput, setMaxInput] = useState(String(filters.maxPrice));
  const [error, setError] = useState("");
  const count = hotelsQuery.data?.pagination.total ?? 0;
  const parsePrice = (value: string) => Number(value.replace(/\D/g, ""));
  const updatePrice = (min: number, max: number) => {
    setMinInput(String(min));
    setMaxInput(String(max));
    setFilters({ minPrice: min, maxPrice: max });
    setError("");
  };
  const preset = (label: string, min: number, max: number) => (
    <Chip
      key={label}
      label={label}
      selected={filters.minPrice === min && filters.maxPrice === max}
      onPress={() => {
        setFilters({ minPrice: min, maxPrice: max });
        setMinInput(String(min));
        setMaxInput(String(max));
        setError("");
      }}
    />
  );
  const toggleType = (type: AccommodationType) =>
    setFilters({
      types: filters.types.includes(type)
        ? filters.types.filter((item) => item !== type)
        : [...filters.types, type],
    });
  const toggleAmenity = (amenity: Amenity) =>
    setFilters({
      amenities: filters.amenities.includes(amenity)
        ? filters.amenities.filter((item) => item !== amenity)
        : [...filters.amenities, amenity],
    });
  const reset = () => {
    resetFilters();
    setMinInput("0");
    setMaxInput("5000000");
    setError("");
  };
  return (
    <TravelerScaffold editorial
      title="Bộ lọc"
      back
      headerRight={
        <ControlPressable onPress={reset}>
          <T localized weight="semibold" style={{ color: colors.primary }}>
            Đặt lại
          </T>
        </ControlPressable>
      }
      footer={
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Button label="Đặt lại" secondary onPress={reset} />
          </View>
          <View style={{ flex: 2 }}>
            <Button
              label={`Xem ${count} chỗ nghỉ`}
              onPress={() => {
                const min = parsePrice(minInput);
                const max = parsePrice(maxInput);
                if (min > max || max <= 0) {
                  setError("Khoảng giá không hợp lệ.");
                  return;
                }
                setFilters({ minPrice: min, maxPrice: max });
                go("results");
              }}
            />
          </View>
        </View>
      }
    >
      <SectionTitle title="Khoảng giá mỗi đêm" />
      <T style={{ color: colors.muted }}>Chọn ngân sách phù hợp cho mỗi đêm</T>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field
            keyboardType="numeric"
            label="Giá từ"
            onChangeText={(value) => {
              setMinInput(value);
              const min = parsePrice(value);
              if (min <= filters.maxPrice) setFilters({ minPrice: min });
            }}
            value={minInput}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            keyboardType="numeric"
            label="Giá đến"
            onChangeText={(value) => {
              setMaxInput(value);
              const max = parsePrice(value);
              if (max >= filters.minPrice) setFilters({ maxPrice: max });
            }}
            value={maxInput}
          />
        </View>
      </View>
      {error ? <T style={{ color: colors.error }}>{error}</T> : null}
      <PriceRangeSlider
        min={filters.minPrice}
        max={filters.maxPrice}
        onChange={updatePrice}
      />
      <T style={{ textAlign: "center", color: colors.muted, fontSize: 12 }}>
        {currency(filters.minPrice)} — {currency(filters.maxPrice)} / đêm
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {preset("Dưới 500K", 0, 500000)}
        {preset("500K–1M", 500000, 1000000)}
        {preset("1M–2M", 1000000, 2000000)}
        {preset("2M–3M", 2000000, 3000000)}
        {preset("Trên 3M", 3000000, 5000000)}
      </View>
      <SectionTitle title="Hạng khách sạn" />
      <T style={{ color: colors.muted, fontSize: 12 }}>Chọn nhiều hạng sao</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Chip
            key={star}
            label={`${star} ★`}
            selected={filters.stars.includes(star)}
            onPress={() =>
              setFilters({
                stars: filters.stars.includes(star)
                  ? filters.stars.filter((value) => value !== star)
                  : [...filters.stars, star],
              })
            }
          />
        ))}
      </View>
      <SectionTitle title="Điểm đánh giá của khách" />
      <T style={{ color: colors.muted, fontSize: 12 }}>
        Từ mức điểm bạn mong muốn
      </T>
      {hotelsQuery.data?.facets.reviewScoreAvailable === 0 ? (
        <T style={{ color: colors.orange, fontSize: 12 }}>
          Các khách sạn hiện chưa có dữ liệu đánh giá đã xác minh.
        </T>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[
          { label: "9+ Tuyệt vời", value: 9 },
          { label: "8+ Rất tốt", value: 8 },
          { label: "7+ Tốt", value: 7 },
          { label: "6+ Khá", value: 6 },
        ].map((item) => (
          <Chip
            key={item.value}
            label={item.label}
            selected={filters.minRating === item.value}
            onPress={() =>
              setFilters({
                minRating: filters.minRating === item.value ? 0 : item.value,
              })
            }
          />
        ))}
      </View>
      <SectionTitle
        title="Loại chỗ ở"
        action="Xem tất cả"
        onPress={() => go("accommodation")}
      />
      <TypeGrid selected={filters.types} toggle={toggleType} preview />
      <SectionTitle
        title="Tiện ích"
        action="Xem tất cả"
        onPress={() => go("amenities")}
      />
      <AmenityChips selected={filters.amenities} toggle={toggleAmenity} />
      <Chip
        label="Hủy miễn phí"
        selected={filters.freeCancellation}
        onPress={() =>
          setFilters({ freeCancellation: !filters.freeCancellation })
        }
      />
    </TravelerScaffold>
  );
}

function SortScreen() {
  const current = useTravelerStore((state) => state.sort);
  const setSort = useTravelerStore((state) => state.setSort);
  const [selected, setSelected] = useState<SortKey>(
    SORT_OPTIONS.some((option) => option.value === current)
      ? current
      : "recommended",
  );
  return (
    <TravelerScaffold editorial
      title="Sắp xếp theo"
      back
      footer={
        <Button
          label="Áp dụng"
          onPress={() => {
            setSort(selected);
            go("results");
          }}
        />
      }
    >
      <T style={{ color: colors.muted, marginBottom: 16 }}>
        Chọn một cách sắp xếp kết quả
      </T>
      <View role="radiogroup" aria-label="Sắp xếp kết quả" style={{ gap: space.md }}>
        {SORT_OPTIONS.map((option) => (
          <ControlPressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected === option.value }}
            tabIndex={selected === option.value ? 0 : -1}
            key={option.value}
            onPress={() => setSelected(option.value)}
            style={{
              borderWidth: 1,
              borderColor:
                selected === option.value ? colors.primary : colors.line,
              borderRadius: 12,
              minHeight: 60,
              padding: 14,
              backgroundColor:
                selected === option.value ? colors.primaryLight : colors.white,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flex: 1 }}>
              <T
                style={{
                  color: selected === option.value ? colors.primary : colors.ink,
                }}
              >
                {option.label}
              </T>
              {option.detail ? (
                <T style={{ color: colors.muted, fontSize: 12 }}>
                  {option.detail}
                </T>
              ) : null}
            </View>
            <T
              style={{
                color: selected === option.value ? colors.primary : color.muted,
                fontSize: 24,
              }}
            >
              {selected === option.value ? "●" : "○"}
            </T>
          </ControlPressable>
        ))}
      </View>
    </TravelerScaffold>
  );
}

function AccommodationScreen() {
  const {
    filters,
    setFilters,
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    sort,
  } = useTravelerStore();
  const hotelsQuery = useHotelStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    1,
    20,
    apiFilters(filters),
    sort,
  );
  const count = hotelsQuery.data?.pagination.total ?? 0;
  const toggle = (type: AccommodationType) =>
    setFilters({
      types: filters.types.includes(type)
        ? filters.types.filter((item) => item !== type)
        : [...filters.types, type],
    });
  return (
    <TravelerScaffold editorial
      title="Loại chỗ ở"
      back
      footer={
        <Button label={`Xem ${count} chỗ nghỉ`} onPress={() => go("results")} />
      }
      headerRight={
        <ControlPressable onPress={() => go("search-entry")}>
          <T localized weight="semibold" style={{ color: colors.primary }}>
            Đóng
          </T>
        </ControlPressable>
      }
    >
      <Card style={{ backgroundColor: colors.primaryLight }}>
        <T weight="semibold">Ở theo cách bạn thích</T>
        <T style={{ color: colors.gray }}>
          Chọn nhiều loại chỗ ở để mở rộng kết quả phù hợp.
        </T>
      </Card>
      <SectionTitle
        title="Loại chỗ ở"
        action={`${filters.types.length} đã chọn`}
      />
      <TypeGrid selected={filters.types} toggle={toggle} />
      <Card>
        <T weight="semibold">Bạn có thể chọn nhiều loại</T>
        <T style={{ color: colors.gray, fontSize: 12 }}>
          Ví dụ: Khách sạn và Resort sẽ cùng xuất hiện trong kết quả.
        </T>
      </Card>
    </TravelerScaffold>
  );
}

function AmenitiesScreen() {
  const {
    filters,
    setFilters,
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    sort,
  } = useTravelerStore();
  const hotelsQuery = useHotelStaySearch(
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    1,
    20,
    apiFilters(filters),
    sort,
  );
  const count = hotelsQuery.data?.pagination.total ?? 0;
  const [expanded, setExpanded] = useState(false);
  const toggle = (amenity: Amenity) =>
    setFilters({
      amenities: filters.amenities.includes(amenity)
        ? filters.amenities.filter((item) => item !== amenity)
        : [...filters.amenities, amenity],
    });
  return (
    <TravelerScaffold editorial
      title="Tiện ích"
      back
      footer={
        <Button label={`Xem ${count} chỗ nghỉ`} onPress={() => go("results")} />
      }
      headerRight={
        <ControlPressable onPress={() => go("search-entry")}>
          <T localized weight="semibold" style={{ color: colors.primary }}>
            Đóng
          </T>
        </ControlPressable>
      }
    >
      <Card style={{ backgroundColor: colors.primaryLight }}>
        <T weight="semibold">Một kỳ nghỉ đúng ý</T>
        <T style={{ color: colors.gray }}>
          Chọn tiện ích nơi ở và trong phòng bạn quan tâm.
        </T>
      </Card>
      <SectionTitle title="Tiện nghi chỗ ở" />
      <T style={{ color: colors.primary, fontSize: 12 }}>
        {filters.amenities.length} đã chọn
      </T>
      <AmenityChips
        selected={filters.amenities}
        toggle={toggle}
        limit={expanded ? 12 : 8}
      />
      <ControlPressable onPress={() => setExpanded(!expanded)}>
        <T weight="semibold" style={{ color: colors.primary }}>
          {expanded ? "Thu gọn" : "Xem tất cả 12 tiện nghi ↓"}
        </T>
      </ControlPressable>
      <SectionTitle title="Tiện nghi phòng" />
      <T style={{ color: colors.gray, fontSize: 12 }}>
        Những chi tiết nhỏ cho kỳ nghỉ thoải mái
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ROOM_AMENITIES.map((item) => (
          <Chip
            key={item}
            label={item}
            selected={filters.amenities.includes(item)}
            onPress={() => toggle(item)}
          />
        ))}
      </View>
      <Card>
        <T weight="semibold">Kết hợp nhiều tiện ích</T>
        <T style={{ color: colors.gray, fontSize: 12 }}>
          Chỉ hiển thị nơi ở đáp ứng tất cả lựa chọn của bạn.
        </T>
      </Card>
    </TravelerScaffold>
  );
}

function MapScreen() {
  const destination = useTravelerStore((state) => state.destination);
  const checkIn = useTravelerStore((state) => state.checkIn);
  const checkOut = useTravelerStore((state) => state.checkOut);
  const rooms = useTravelerStore((state) => state.rooms);
  const adults = useTravelerStore((state) => state.adults);
  const children = useTravelerStore((state) => state.children);
  const filters = useTravelerStore((state) => state.filters);
  const sort = useTravelerStore((state) => state.sort);
  const [bounds, setBounds] = useState<HotelMapBounds>(DEFAULT_VIETNAM_MAP_BOUNDS);
  const [visibleBounds, setVisibleBounds] = useState<HotelMapBounds>(DEFAULT_VIETNAM_MAP_BOUNDS);
  const [selectedId, setSelectedId] = useState<string>();
  const hotelsQuery = useHotelMapSearch(
    bounds,
    destination,
    checkIn,
    checkOut,
    adults,
    children,
    rooms,
    apiFilters(filters),
    sort,
  );
  const hotels = hotelsQuery.data?.items ?? [];
  const resolvedSelectedId = hotels.some((item) => item.id === selectedId)
    ? selectedId
    : hotels[0]?.id;
  const hotelQuery = usePublicHotel(resolvedSelectedId ?? "");
  const hotel = hotelQuery.data;
  return (
    <TravelerScaffold editorial
      title="Tìm trên bản đồ"
      back
      scroll={false}
      background={colors.white}
    >
      <View
        style={{
          flex: 1,
          margin: -16,
          backgroundColor: semantic.success.surface,
          overflow: "hidden",
        }}
      >
        <PublicHotelMap
          hotels={hotels}
          selectedId={resolvedSelectedId}
          onSelect={setSelectedId}
          onBoundsChange={setVisibleBounds}
        />
        <View
          style={{ position: "absolute", left: 16, right: 16, top: 16, gap: 8 }}
        >
          <Card
            style={{ borderRadius: 30, alignItems: "center", elevation: 4 }}
          >
            <T weight="semibold" style={{ fontSize: 13 }}>
              {destination || "Tất cả khu vực"} · {hotels.length} chỗ ở
              {hotelsQuery.data?.truncated ? "+" : ""}
            </T>
          </Card>
          <Chip
            label="Tìm ở khu vực này"
            onPress={() => {
              setSelectedId(undefined);
              setBounds(visibleBounds);
            }}
          />
        </View>
        {hotelsQuery.isPending ? (
          <Card style={{ position: "absolute", left: 16, right: 16, top: 100 }}>
            <T>Đang tải chỗ ở...</T>
          </Card>
        ) : null}
        {hotelsQuery.isError ? (
          <Card
            onPress={() => void hotelsQuery.refetch()}
            style={{ position: "absolute", left: 16, right: 16, top: 100 }}
          >
            <T>Không tải được bản đồ. Chạm để thử lại.</T>
          </Card>
        ) : null}
        {!hotelsQuery.isPending && !hotelsQuery.isError && !hotels.length ? (
          <Card style={{ position: "absolute", left: 16, right: 16, top: 100 }}>
            <T>Chưa có chỗ ở được duyệt trong khu vực này.</T>
          </Card>
        ) : null}
        {hotel ? (
          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: colors.white,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              gap: 12,
            }}
          >
            <ControlPressable
              onPress={() => {
                useTravelerStore.getState().selectHotel(hotel.id, true);
                go("hotel-detail", { hotelId: hotel.id });
              }}
              style={{ flexDirection: "row", gap: 12 }}
            >
              {hotel.coverImageUrl ? (
                <Image
                  source={{ uri: publicMediaUrl(hotel.coverImageUrl) }}
                  style={{ width: 96, height: 84, borderRadius: 12 }}
                />
              ) : (
                <View
                  style={{
                    width: 96,
                    height: 84,
                    borderRadius: 12,
                    backgroundColor: colors.primaryLight,
                  }}
                />
              )}
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="semibold">{hotel.name}</T>
                <T style={{ color: colors.muted, fontSize: 12 }}>
                  {[hotel.addressLine, hotel.city].filter(Boolean).join(", ")}
                </T>
                <T style={{ color: colors.primaryDark, fontSize: 12 }}>
                  Xem chi tiết chỗ ở
                </T>
              </View>
            </ControlPressable>
          </View>
        ) : null}
      </View>
    </TravelerScaffold>
  );
}

function NearbyScreen() {
  const {
    checkIn,
    checkOut,
    staySelection,
    adults,
    children,
    rooms,
    filters,
  } = useTravelerStore();
  const hasStay = confirmedSearchStay(staySelection, checkIn, checkOut);
  const [mode, setMode] = useState<"location" | "landmark">("location");
  const [landmark, setLandmark] = useState("Cầu Rồng Đà Nẵng");
  const [radiusKm, setRadiusKm] = useState(5);
  const [nearbySort, setNearbySort] = useState<"distance" | "recommended">(
    "distance",
  );
  const [anchor, setAnchor] = useState<
    | { type: "coordinates"; latitude: number; longitude: number }
    | { type: "landmark"; landmark: string }
    | null
  >(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const nearby = useNearbyHotelSearch(
    anchor,
    radiusKm,
    hasStay ? checkIn : "",
    hasStay ? checkOut : "",
    adults,
    children,
    rooms,
    apiFilters(filters),
    nearbySort,
  );

  const findCurrentLocation = async () => {
    setLocationError("");
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setMode("landmark");
        setAnchor(null);
        setLocationError(
          "Bạn chưa cấp quyền vị trí. Hãy nhập điểm mốc để tiếp tục.",
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setAnchor({
        type: "coordinates",
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      setLocationError(
        "Không lấy được vị trí hiện tại. Hãy bật định vị hoặc nhập điểm mốc.",
      );
    } finally {
      setLocating(false);
    }
  };

  const searchLandmark = () => {
    const value = landmark.trim();
    if (!value) {
      setLocationError("Hãy nhập tên điểm mốc.");
      return;
    }
    setLocationError("");
    setAnchor({ type: "landmark", landmark: value });
  };

  return (
    <TravelerScaffold editorial title="Khách sạn gần bạn" back>
      <StaySummary onPress={() => go("dates")} />
      {!hasStay ? (
        <Card style={{ borderColor: color.warning, borderWidth: 1 }}>
          <T weight="semibold">Chọn ngày lưu trú trước khi tìm</T>
          <T style={{ color: colors.muted, fontSize: 12 }}>
            Kết quả chỉ hiển thị khách sạn thực sự còn phòng theo ngày và số khách.
          </T>
          <Button label="Chọn ngày" onPress={() => go("dates")} />
        </Card>
      ) : null}

      <SectionTitle title="Tìm quanh đâu?" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip
          label="Vị trí hiện tại"
          selected={mode === "location"}
          onPress={() => {
            setMode("location");
            setAnchor(null);
            setLocationError("");
          }}
        />
        <Chip
          label="Điểm mốc"
          selected={mode === "landmark"}
          onPress={() => {
            setMode("landmark");
            setAnchor(null);
            setLocationError("");
          }}
        />
      </View>

      {mode === "location" ? (
        <Card>
          <T weight="semibold">Dùng vị trí của thiết bị</T>
          <T style={{ color: colors.muted, fontSize: 12 }}>
            Tọa độ chỉ được gửi để tính khoảng cách và không được lưu vào hồ sơ.
          </T>
          <Button
            disabled={!hasStay || locating}
            label={locating ? "Đang xác định vị trí..." : "Tìm quanh vị trí hiện tại"}
            onPress={() => void findCurrentLocation()}
          />
        </Card>
      ) : (
        <Card>
          <Field
            label="Điểm mốc"
            onChangeText={setLandmark}
            placeholder="Ví dụ: Cầu Rồng Đà Nẵng"
            value={landmark}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {["Cầu Rồng Đà Nẵng", "Bãi biển Mỹ Khê", "Phố cổ Hội An"].map(
              (item) => (
                <Chip
                  key={item}
                  label={item}
                  onPress={() => setLandmark(item)}
                  selected={landmark === item}
                  small
                />
              ),
            )}
          </View>
          <Button
            disabled={!hasStay}
            label="Tìm gần điểm mốc"
            onPress={searchLandmark}
          />
        </Card>
      )}
      {locationError ? <T style={{ color: colors.error }}>{locationError}</T> : null}

      <SectionTitle title="Bán kính" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[2, 5, 10, 25].map((value) => (
          <Chip
            key={value}
            label={`${value} km`}
            onPress={() => setRadiusKm(value)}
            selected={radiusKm === value}
          />
        ))}
      </View>
      <SectionTitle title="Sắp xếp" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip
          label="Gần nhất"
          onPress={() => setNearbySort("distance")}
          selected={nearbySort === "distance"}
        />
        <Chip
          label="Đề xuất"
          onPress={() => setNearbySort("recommended")}
          selected={nearbySort === "recommended"}
        />
      </View>

      {nearby.isFetching ? <ActivityIndicator color={colors.primary} /> : null}
      {nearby.isError ? (
        <EmptyState
          action="Thử lại"
          detail="Không tìm được điểm mốc hoặc không thể kết nối máy chủ."
          onPress={() => void nearby.refetch()}
          title="Không tải được khách sạn gần đây"
        />
      ) : null}
      {nearby.data ? (
        <Card style={{ backgroundColor: colors.primaryLight }}>
          <T weight="semibold">
            {nearby.data.pagination.total} khách sạn quanh {nearby.data.anchor.label}
          </T>
          <T style={{ color: colors.muted, fontSize: 12 }}>
            Trong bán kính {nearby.data.anchor.radiusKm} km · khoảng cách do máy chủ tính.
          </T>
        </Card>
      ) : null}
      {nearby.data && !nearby.data.items.length ? (
        <EmptyState
          action="Mở rộng 25 km"
          detail="Không có khách sạn còn phòng phù hợp trong bán kính đang chọn."
          onPress={() => setRadiusKm(25)}
          title="Chưa tìm thấy chỗ ở"
        />
      ) : null}
      {nearby.data?.items.map((hotel) => (
        <PublicHotelCard hotel={hotel} fromSearch key={hotel.id} />
      ))}
    </TravelerScaffold>
  );
}

export function SearchScreen({ id, hotelId, roomId }: { id: SearchScreenId; hotelId?: string; roomId?: string }) {
  if (id === "search-entry") return <SearchEntryScreen />;
  if (id === "destination") return <DestinationScreen />;
  if (id === "dates") return <DatesScreen hotelId={hotelId} roomId={roomId} />;
  if (id === "guests") return <GuestsScreen hotelId={hotelId} />;
  if (id === "results") return <ResultsScreen />;
  if (id === "filters") return <FilterScreen />;
  if (id === "sort") return <SortScreen />;
  if (id === "accommodation") return <AccommodationScreen />;
  if (id === "amenities") return <AmenitiesScreen />;
  if (id === "map" || id === "map-preview") return <MapScreen />;
  if (id === "nearby") return <NearbyScreen />;
  return (
    <TravelerScaffold editorial title="Không có kết quả" back>
      <EmptyState
        action="Điều chỉnh bộ lọc"
        detail="Thử nới khoảng giá hoặc chọn khu vực khác."
        onPress={() => go("filters")}
        title="Không tìm thấy khách sạn phù hợp"
      />
    </TravelerScaffold>
  );
}
