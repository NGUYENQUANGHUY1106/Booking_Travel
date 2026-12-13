import { router, type Href } from "expo-router";
import { ControlPressable } from "@/components/control";
import { useControlFocus } from "@/theme/control-focus";
import { breakpoint, color, radius, semantic, space, touchTarget, typography } from "@/theme";
import { useMemo, useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import {
  Image,
  Platform,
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
  Chip,
  EmptyState,
  FigmaIcon,
  SectionTitle,
  T,
  TravelerScaffold,
  go,
} from "./ui";

const notificationIcon = require("./assets/308c8.svg");
const searchIcon = require("./assets/0823a.svg");
const COASTAL_PHOTO = require("./assets/a6086.png");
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
  const searchFocus = useControlFocus();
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
      <View style={[styles.hero, desktop && styles.heroWide]}>
        <View style={styles.heroBody}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              {!desktop ? <T weight="bold" style={styles.brand}>
                Booking Travel
              </T> : null}
              <T style={styles.greeting}>
                {session ? `Xin chào, ${firstName}` : "Xin chào, bạn"}
              </T>
              <T accessibilityRole="header" localized weight="bold" style={[styles.heading, desktop && styles.headingWide]}>
                Khám phá chỗ ở thật
              </T>
            </View>
            {!desktop ? <>
            <ControlPressable
              accessibilityRole="button"
              accessibilityLabel="Thông báo"
              onPress={() => go("notifications")}
              style={styles.roundButton}
            >
              <FigmaIcon source={notificationIcon} />
            </ControlPressable>
            <ControlPressable
              accessibilityRole="button"
              accessibilityLabel={session && profile.avatarUrl ? "Tài khoản" : `Tài khoản ${session ? initials(displayName) : "BT"}`}
              onPress={() => router.push("/user/profile" as Href)}
              style={[styles.roundButton, styles.avatar]}
            >
              {session && profile.avatarUrl ? (
                <Image
                  source={{ uri: absoluteMediaUrl(profile.avatarUrl) }}
                  style={styles.avatarImage}
                />
              ) : (
                <T aria-hidden accessibilityElementsHidden weight="bold" style={styles.avatarText}>
                  {session ? initials(displayName) : "BT"}
                </T>
              )}
            </ControlPressable>
            </> : null}
          </View>

          <View style={styles.searchBox}>
            <FigmaIcon source={searchIcon} size={20} />
            <TextInput
              accessibilityLabel="Tìm khách sạn hoặc địa điểm"
              onChangeText={setKeyword}
              onFocus={searchFocus.onFocus}
              onBlur={searchFocus.onBlur}
              onSubmitEditing={submitSearch}
              placeholder="Bạn muốn đi đâu?"
              placeholderTextColor={color.muted}
              returnKeyType="search"
              style={[styles.searchInput, searchFocus.ring]}
              value={keyword}
            />
            {keyword ? (
              <ControlPressable
                accessibilityRole="button"
                accessibilityLabel="Xóa tìm kiếm"
                style={styles.clearButton}
                onPress={() => setKeyword("")}
              >
                <T weight="bold" style={styles.clearSearch}>
                  ×
                </T>
              </ControlPressable>
            ) : null}
            <ControlPressable
              accessibilityRole="button"
              accessibilityLabel="Tìm kiếm"
              onPress={submitSearch}
              style={styles.searchButton}
            >
              <T localized weight="semibold" style={styles.searchButtonText}>
                Tìm
              </T>
            </ControlPressable>
          </View>

        </View>
        {desktop ? <Image accessible={false} source={COASTAL_PHOTO} resizeMode="cover" style={styles.heroPhoto} /> : null}
      </View>

      <HotelComparisonShortcut />

      <View style={styles.aiCard}>
        <T localized weight="semibold" style={styles.aiTitle}>Tìm nơi ở theo cách của bạn</T>
        <T localized style={styles.aiDetail}>Mô tả nơi bạn muốn ở, trợ lý sẽ tìm trong khách sạn đang mở bán.</T>
        <ControlPressable accessibilityRole="button" onPress={() => go("ai-search", keyword.trim() ? { prompt: keyword.trim() } : undefined)} style={styles.aiButton}>
          <T localized weight="semibold" style={styles.aiButtonText}>Tìm cùng AI</T>
        </ControlPressable>
        <View style={styles.aiPrompts}>
          {[
            "Gần biển",
            "Dưới 2 triệu/đêm",
            "Có hồ bơi",
          ].map((prompt) => (
            <ControlPressable key={prompt} accessibilityRole="button" onPress={() => go("ai-search", { prompt: [keyword.trim(), prompt].filter(Boolean).join(" ") })} style={styles.aiPrompt}>
              <T style={styles.aiPromptText}>{prompt}</T>
            </ControlPressable>
          ))}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.horizontalStrip}
        contentContainerStyle={styles.categoryList}
      >
        <Chip
          label="Tất cả"
          selected={category === "ALL"}
          onPress={() => setCategory("ALL")}
        />
        {CATEGORY_ORDER.map((type) => (
          <Chip
            key={type}
            label={ACCOMMODATION_TYPE_LABELS[type]}
            selected={category === type}
            onPress={() => setCategory(type)}
          />
        ))}
      </ScrollView>

      {hotelsQuery.isPending ? (
        <View style={styles.stateCard}>
          <ActivityIndicator color={color.primary} />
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
                <ControlPressable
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
                      {destination.count} khách sạn
                    </T>
                  </View>
                </ControlPressable>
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
            <ActivityIndicator color={color.primary} />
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

const styles = StyleSheet.create({
  hotelList: { gap: space.lg },
  hotelGrid: { flexDirection: "row", flexWrap: "wrap" },
  hotelColumn: { width: "48.5%", minWidth: 0 },
  suggestedHotel: { gap: space.sm },
  hero: { borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, borderRadius: radius.overlay },
  heroWide: { flexDirection: "row", alignItems: "center" },
  heroBody: { flex: 1, minWidth: 0, gap: space.lg, padding: space.lg },
  heroPhoto: { width: "44%", height: 264, margin: space.md, borderRadius: radius.xl },
  headingWide: { ...typography.heroWide },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerCopy: { flex: 1, minWidth: 0 },
  brand: { color: color.primary, fontFamily: typography.family.display, ...typography.caption },
  greeting: { color: color.muted, fontSize: 13, marginTop: 3 },
  heading: { color: color.primary, fontFamily: typography.family.display, ...typography.editorial, borderBottomWidth: 2, borderBottomColor: color.accent, alignSelf: "flex-start", paddingBottom: space.xs },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  avatar: { overflow: "hidden", backgroundColor: color.primary },
  avatarImage: { width: 42, height: 42 },
  avatarText: { color: color.surface, fontSize: 13 },
  searchBox: {
    minHeight: 56,
    paddingLeft: space.md,
    paddingRight: space.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.borderControl,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: color.foreground,
    ...typography.label,
    fontFamily: typography.family.regular,
    paddingVertical: space.sm,
  },
  clearButton: { minWidth: touchTarget.compact, minHeight: touchTarget.standard, alignItems: "center", justifyContent: "center" },
  clearSearch: { color: color.muted, fontSize: 24, paddingHorizontal: 4 },
  searchButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.primary,
  },
  searchButtonText: { color: color.surface },
  aiCard: { padding: space.lg, gap: space.sm, borderRadius: radius.xl, borderWidth: 1, borderColor: color.border, backgroundColor: semantic.ai.surface },
  aiTitle: { fontSize: 17, color: color.ai },
  aiDetail: { color: color.muted, lineHeight: 20 },
  aiButton: { minHeight: touchTarget.standard, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: color.primary, alignSelf: "flex-start", justifyContent: "center" },
  aiButtonText: { color: color.surface },
  aiPrompts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  aiPrompt: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: touchTarget.compact, justifyContent: "center" },
  aiPromptText: { color: color.ai, fontSize: 12 },
  horizontalStrip: { flexGrow: 0, flexShrink: 0 },
  categoryList: {
    minHeight: 40,
    gap: 8,
    alignItems: "center",
    paddingRight: 16,
  },
  stateCard: {
    minHeight: 90,
    padding: 20,
    gap: 10,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surface,
  },
  stateText: { color: color.muted, textAlign: "center", lineHeight: 20 },
  destinationList: {
    gap: 12,
    alignItems: "flex-start",
    paddingRight: 16,
  },
  destinationCard: {
    width: 180,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  destinationImage: { width: "100%", height: 112 },
  destinationPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surfaceSubtle,
  },
  destinationPlaceholderText: { color: color.muted, fontSize: 12 },
  destinationCopy: { padding: 12, gap: 3 },
  destinationName: { color: color.foreground, fontSize: 16 },
  destinationCount: { color: color.muted, fontSize: 12 },
});
