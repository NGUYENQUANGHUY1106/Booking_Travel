import { router, type Href } from "expo-router";
import { breakpoint, color, radius, space, typography } from "@/theme";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

import { absoluteMediaUrl } from "@/services/media-url";
import {
  ACCOMMODATION_TYPE_LABELS,
  filterDiscoveryHotels,
  groupHotelDestinations,
  splitDiscoveryHotels,
  type DiscoveryCategory,
} from "./hotel-discovery";
import { useHotelRecommendations } from "./hotel-recommendations";
import { HotelMatchExplanation } from "./HotelMatchExplanation";
import { HotelComparisonShortcut } from "./HotelComparisonControls";
import { PublicHotelCard } from "./PublicHotelCard";
import {
  publicMediaUrl,
  usePublicHotelDiscovery,
  type PublicAccommodationType,
} from "./public-hotels";
import { useTravelerStore } from "./store";
import {
  EmptyState,
  FigmaIcon,
  SectionTitle,
  T,
  TravelerScaffold,
  go,
} from "./ui";

const notificationIcon = require("./assets/308c8.svg");
const searchIcon = require("./assets/0823a.svg");
const CATEGORY_ORDER: PublicAccommodationType[] = [
  "HOTEL",
  "RESORT",
  "HOMESTAY",
  "VILLA",
  "APARTMENT",
  "HOSTEL",
];

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "BT"
  );
}

export function HomeScreen() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === "web" && width >= breakpoint.desktop;
  const session = useTravelerStore((state) => state.session);
  const profile = useTravelerStore((state) => state.profile);
  const setSearch = useTravelerStore((state) => state.setSearch);
  const hotelsQuery = usePublicHotelDiscovery();
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState<DiscoveryCategory>("ALL");
  const showRecommendations = !keyword.trim() && category === "ALL";
  const recommendations = useHotelRecommendations(showRecommendations);
  const suggested = recommendations.isError ? undefined : recommendations.data;
  const hotels = useMemo(() => hotelsQuery.data ?? [], [hotelsQuery.data]);
  const filteredHotels = useMemo(
    () => filterDiscoveryHotels(hotels, keyword, category),
    [category, hotels, keyword],
  );
  const sections = useMemo(
    () => splitDiscoveryHotels(filteredHotels),
    [filteredHotels],
  );
  const suggestedIds = new Set(suggested?.items.map(({ hotel }) => hotel.id));
  const featured = sections.featured.filter(({ id }) => !suggestedIds.has(id));
  const otherHotels = sections.recommended.filter(({ id }) => !suggestedIds.has(id));
  const destinations = useMemo(() => groupHotelDestinations(hotels), [hotels]);
  const displayName = session ? profile.name.trim() || session.email : "";
  const firstName = displayName.split(/\s+/).at(-1) || "bạn";

  const submitSearch = () => {
    const search = keyword.trim();
    setSearch({ destination: search });
    go("results");
  };

  return (
    <TravelerScaffold wide>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          {!desktop ? <T weight="bold" style={styles.brand}>
            BOOKING TRAVEL
          </T> : null}
          <T style={styles.greeting}>
            {session ? `Xin chào, ${firstName}` : "Xin chào, bạn"}
          </T>
          <T accessibilityRole="header" localized weight="bold" style={styles.heading}>
            Khám phá chỗ ở thật
          </T>
        </View>
        {!desktop ? <>
        <Pressable
          accessibilityLabel="Thông báo"
          onPress={() => go("notifications")}
          style={styles.roundButton}
        >
          <FigmaIcon source={notificationIcon} />
        </Pressable>
        <Pressable
          accessibilityLabel="Tài khoản"
          onPress={() => router.push("/user/profile" as Href)}
          style={[styles.roundButton, styles.avatar]}
        >
          {session && profile.avatarUrl ? (
            <Image
              source={{ uri: absoluteMediaUrl(profile.avatarUrl) }}
              style={styles.avatarImage}
            />
          ) : (
            <T weight="bold" style={styles.avatarText}>
              {session ? initials(displayName) : "BT"}
            </T>
          )}
        </Pressable>
        </> : null}
      </View>

      <View style={styles.searchBox}>
        <FigmaIcon source={searchIcon} size={20} />
        <TextInput
          accessibilityLabel="Tìm khách sạn hoặc địa điểm"
          onChangeText={setKeyword}
          onSubmitEditing={submitSearch}
          placeholder="Bạn muốn đi đâu?"
          placeholderTextColor="#94A3B8"
          returnKeyType="search"
          style={styles.searchInput}
          value={keyword}
        />
        {keyword ? (
          <Pressable
            accessibilityLabel="Xóa tìm kiếm"
            onPress={() => setKeyword("")}
          >
            <T weight="bold" style={styles.clearSearch}>
              ×
            </T>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel="Tìm kiếm"
          onPress={submitSearch}
          style={styles.searchButton}
        >
          <T localized weight="semibold" style={styles.searchButtonText}>
            Tìm
          </T>
        </Pressable>
      </View>

      <HotelComparisonShortcut />

      <View style={styles.aiCard}>
        <T localized weight="semibold" style={styles.aiTitle}>Tìm nơi ở theo cách của bạn</T>
        <T localized style={styles.aiDetail}>Mô tả nơi bạn muốn ở, trợ lý sẽ tìm trong khách sạn đang mở bán.</T>
        <Pressable accessibilityRole="button" onPress={() => go("ai-search", keyword.trim() ? { prompt: keyword.trim() } : undefined)} style={styles.aiButton}>
          <T localized weight="semibold" style={styles.aiButtonText}>✦ Tìm cùng AI</T>
        </Pressable>
        <View style={styles.aiPrompts}>
          {[
            "Gần biển",
            "Dưới 2 triệu/đêm",
            "Có hồ bơi",
          ].map((prompt) => (
            <Pressable key={prompt} accessibilityRole="button" onPress={() => go("ai-search", { prompt: [keyword.trim(), prompt].filter(Boolean).join(" ") })} style={styles.aiPrompt}>
              <T style={styles.aiPromptText}>{prompt}</T>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.horizontalStrip}
        contentContainerStyle={styles.categoryList}
      >
        <CategoryChip
          label="Tất cả"
          selected={category === "ALL"}
          onPress={() => setCategory("ALL")}
        />
        {CATEGORY_ORDER.map((type) => (
          <CategoryChip
            key={type}
            label={ACCOMMODATION_TYPE_LABELS[type]}
            selected={category === type}
            onPress={() => setCategory(type)}
          />
        ))}
      </ScrollView>

      {hotelsQuery.isPending ? (
        <View style={styles.stateCard}>
          <ActivityIndicator color="#2563EB" />
          <T localized style={styles.stateText}>Đang tải khách sạn từ cơ sở dữ liệu...</T>
        </View>
      ) : null}
      {hotelsQuery.isError ? (
        <EmptyState
          action="Thử lại"
          detail="Không thể lấy danh sách khách sạn từ máy chủ. Hãy kiểm tra backend và kết nối mạng."
          onPress={() => void hotelsQuery.refetch()}
          title="Không tải được khách sạn"
        />
      ) : null}
      {!hotelsQuery.isPending && !hotelsQuery.isError && !hotels.length ? (
        <EmptyState
          detail="Cơ sở dữ liệu hiện chưa có khách sạn đã được duyệt và công khai."
          title="Chưa có khách sạn để khám phá"
        />
      ) : null}

      {!hotelsQuery.isPending && !hotelsQuery.isError && hotels.length ? (
        <>
          <SectionTitle title="Điểm đến có khách sạn" />
          {destinations.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalStrip}
              contentContainerStyle={styles.destinationList}
            >
              {destinations.map((destination) => (
                <Pressable
                  accessibilityRole="button"
                  key={destination.name}
                  onPress={() => {
                    setKeyword(destination.name);
                    setSearch({ destination: destination.name });
                    go("results");
                  }}
                  style={styles.destinationCard}
                >
                  {destination.coverImageUrl ? (
                    <Image
                      source={{
                        uri: publicMediaUrl(destination.coverImageUrl),
                      }}
                      style={styles.destinationImage}
                    />
                  ) : (
                    <View
                      style={[
                        styles.destinationImage,
                        styles.destinationPlaceholder,
                      ]}
                    >
                      <T localized style={styles.destinationPlaceholderText}>
                        Chưa có ảnh
                      </T>
                    </View>
                  )}
                  <View style={styles.destinationCopy}>
                    <T
                      numberOfLines={1}
                      weight="semibold"
                      style={styles.destinationName}
                    >
                      {destination.name}
                    </T>
                    <T style={styles.destinationCount}>
                      {destination.count} khách sạn trong CSDL
                    </T>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <T style={styles.stateText}>
              Các khách sạn chưa cập nhật thành phố hoặc tỉnh.
            </T>
          )}

          {featured.length || !filteredHotels.length ? (
            <SectionTitle title="Khách sạn nổi bật" />
          ) : null}
          {featured.length ? (
            <View style={[styles.hotelList, desktop && styles.hotelGrid]}>
              {featured.map((hotel) => (
                <View key={hotel.id} style={desktop && styles.hotelColumn}>
                  <PublicHotelCard hotel={hotel} />
                </View>
              ))}
            </View>
          ) : !filteredHotels.length ? (
            <EmptyState
              detail="Không có khách sạn trong cơ sở dữ liệu khớp từ khóa hoặc danh mục đã chọn."
              title="Không tìm thấy khách sạn"
            />
          ) : null}


        </>
      ) : null}
      {showRecommendations ? (
        <>
          <SectionTitle
            title={
              suggested?.mode === "PERSONALIZED"
                ? "Gợi ý theo sở thích"
                : "Khách sạn gợi ý"
            }
          />
          {recommendations.isPending ? (
            <ActivityIndicator color="#2563EB" />
          ) : null}
          {recommendations.isError ? (
            <EmptyState
              title="Không tải được gợi ý"
              detail="Bạn vẫn có thể tìm khách sạn theo điều kiện lưu trú."
              action="Thử lại"
              onPress={() => void recommendations.refetch()}
            />
          ) : null}
          <View style={[styles.hotelList, desktop && styles.hotelGrid]}>
          {suggested?.items.map((item) => (
            <View key={item.hotel.id} style={[styles.suggestedHotel, desktop && styles.hotelColumn]}>
              <PublicHotelCard hotel={item.hotel} fromSearch />
              <HotelMatchExplanation recommendation={item} />
            </View>
          ))}
          </View>
          {suggested?.items.length === 0 ? (
            <T localized style={styles.stateText}>
              Chưa có khách sạn phù hợp với điều kiện hiện tại.
            </T>
          ) : null}
        </>
      ) : null}
      {otherHotels.length ? (
        <>
          <SectionTitle title="Khách sạn khác" />
          <View style={[styles.hotelList, desktop && styles.hotelGrid]}>
            {otherHotels.map((hotel) => (
              <View key={hotel.id} style={desktop && styles.hotelColumn}>
                <PublicHotelCard hotel={hotel} />
              </View>
            ))}
          </View>
        </>
      ) : null}
    </TravelerScaffold>
  );
}

function CategoryChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.categoryChip, selected && styles.categoryChipSelected]}
    >
      <T
        weight="semibold"
        style={[styles.categoryText, selected && styles.categoryTextSelected]}
      >
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hotelList: { gap: space.lg },
  hotelGrid: { flexDirection: "row", flexWrap: "wrap" },
  hotelColumn: { width: "48.5%", minWidth: 0 },
  suggestedHotel: { gap: space.sm },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerCopy: { flex: 1, minWidth: 0 },
  brand: { color: color.primary, fontFamily: typography.family.display, ...typography.caption },
  greeting: { color: color.muted, fontSize: 13, marginTop: 3 },
  heading: { color: color.primary, fontFamily: typography.family.display, ...typography.editorial },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  avatar: { overflow: "hidden", backgroundColor: "#2563EB" },
  avatarImage: { width: 42, height: 42 },
  avatarText: { color: "#FFFFFF", fontSize: 13 },
  searchBox: {
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: color.borderControl,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: "#1E293B",
    fontSize: 15,
    paddingVertical: 10,
  },
  clearSearch: { color: "#64748B", fontSize: 24, paddingHorizontal: 4 },
  searchButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.primary,
  },
  searchButtonText: { color: "#FFFFFF" },
  aiCard: { padding: 16, gap: 10, borderRadius: 16, backgroundColor: "#EDE9FE" },
  aiTitle: { fontSize: 17, color: "#312E81" },
  aiDetail: { color: "#4B5563", lineHeight: 20 },
  aiButton: { minHeight: 44, borderRadius: 12, backgroundColor: "#7C3AED", alignItems: "center", justifyContent: "center" },
  aiButtonText: { color: "#FFFFFF" },
  aiPrompts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  aiPrompt: { backgroundColor: "#FFFFFF", borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7 },
  aiPromptText: { color: "#5B21B6", fontSize: 12 },
  horizontalStrip: { flexGrow: 0, flexShrink: 0 },
  categoryList: {
    minHeight: 40,
    gap: 8,
    alignItems: "center",
    paddingRight: 16,
  },
  categoryChip: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  categoryChipSelected: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  categoryText: { color: "#475569", fontSize: 13 },
  categoryTextSelected: { color: "#FFFFFF" },
  stateCard: {
    minHeight: 90,
    padding: 20,
    gap: 10,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  stateText: { color: "#64748B", textAlign: "center", lineHeight: 20 },
  destinationList: {
    gap: 12,
    alignItems: "flex-start",
    paddingRight: 16,
  },
  destinationCard: {
    width: 180,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  destinationImage: { width: "100%", height: 112 },
  destinationPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E8EFF8",
  },
  destinationPlaceholderText: { color: "#64748B", fontSize: 12 },
  destinationCopy: { padding: 12, gap: 3 },
  destinationName: { color: "#1E293B", fontSize: 16 },
  destinationCount: { color: "#64748B", fontSize: 12 },
});
