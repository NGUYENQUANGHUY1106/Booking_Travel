import { ControlPressable } from '@/components/control';
import { color, interaction, radius, space, touchTarget, typography } from '@/theme';
import { useDisplayMoney, useTravelerLanguage } from './display-preferences';
import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { useFavoriteHotel } from "@/features/favorites";
import { HotelComparisonToggle } from "./HotelComparisonControls";
import { publicHotelPrice } from "./hotel-discovery";
import { publicMediaUrl, type PublicHotel } from "./public-hotels";
import { useTravelerStore } from "./store";
import { confirmedSearchStay } from "./stay-context";
import { formatDistance } from "./nearby-search";
import { colors } from "./theme";
import { T, go } from "./ui";

function formatPrice(hotel: PublicHotel, selectedDates: boolean, money: ReturnType<typeof useDisplayMoney>, t: ReturnType<typeof useTravelerLanguage>) {
  const stayPrice = hotel.stayPriceFrom ? Number(hotel.stayPriceFrom) : null;
  const price =
    stayPrice !== null && Number.isFinite(stayPrice)
      ? stayPrice
      : publicHotelPrice(hotel);
  if (price === undefined) return t("Chưa có giá phòng");
  const formatted = money(price, hotel.currency || "VND");
  return hotel.stayPriceFrom && hotel.stayNights
    ? `${t('Từ')} ${formatted} / ${hotel.stayNights} ${t('đêm')}`
    : `${t(selectedDates ? "Từ" : "Giá chuẩn từ")} ${formatted} ${t("/ đêm")}`;
}

export function PublicHotelCard({
  hotel,
  compact = false,
  fromSearch = false,
}: {
  hotel: PublicHotel;
  compact?: boolean;
  fromSearch?: boolean;
}) {
  const money = useDisplayMoney();
  const t = useTravelerLanguage();
  const selectHotel = useTravelerStore((state) => state.selectHotel);
  const checkIn = useTravelerStore((state) => state.checkIn);
  const checkOut = useTravelerStore((state) => state.checkOut);
  const staySelection = useTravelerStore((state) => state.staySelection);
  const [imageFailed, setImageFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const favorite = useFavoriteHotel(hotel.id);
  const address = [hotel.addressLine, hotel.city, hotel.province]
    .filter(Boolean)
    .join(", ");
  const distance = formatDistance(hotel.distanceMeters);

  const open = () => {
    if (opening) return;
    setOpening(true);
    selectHotel(hotel.id, fromSearch);
    go("hotel-detail", { hotelId: hotel.id });
    setTimeout(() => setOpening(false), 700);
  };

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      <ControlPressable
        accessibilityRole="button"
        accessibilityLabel={`Xem ${hotel.name}`}
        disabled={opening}
        onPress={open}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        {hotel.coverImageUrl && !imageFailed ? (
          <Image
            accessibilityLabel={`Ảnh ${hotel.name}`}
            onError={() => setImageFailed(true)}
            resizeMode="cover"
            source={{ uri: publicMediaUrl(hotel.coverImageUrl) }}
            style={[styles.image, compact && styles.imageCompact]}
          />
        ) : (
          <View
            style={[
              styles.image,
              compact && styles.imageCompact,
              styles.imagePlaceholder,
            ]}
          >
            <T weight="semibold" style={styles.placeholderText}>
              Khách sạn chưa có ảnh công khai
            </T>
          </View>
        )}
        <View style={styles.content}>
          <T numberOfLines={2} weight="semibold" style={styles.name}>
            {hotel.name}
          </T>
          <T numberOfLines={2} style={styles.address}>
            {address || "Chưa cập nhật địa chỉ"}
          </T>
          {distance ? (
            <T weight="semibold" style={styles.distance}>
              Cách điểm tìm kiếm {distance}
            </T>
          ) : null}
          <View style={styles.metaRow}>
            <T weight="semibold" style={styles.star}>
              {hotel.starRating > 0
                ? `★ ${hotel.starRating} sao`
                : "Chưa xếp hạng sao"}
            </T>
            <T style={styles.meta}>·</T>
            <T style={styles.meta}>
              {hotel.roomCount > 0
                ? `${hotel.roomCount} hạng phòng đang mở`
                : "Chưa có phòng khả dụng"}
            </T>
          </View>
          <T localized style={styles.review}>
            {hotel.reviewScore === null
              ? "Chưa có dữ liệu đánh giá từ khách"
              : `${hotel.reviewScore}/10 · ${new Intl.NumberFormat("vi-VN").format(hotel.reviewCount)} đánh giá`}
          </T>
          <T weight="bold" style={styles.price}>
            {formatPrice(
              hotel,
              fromSearch &&
                confirmedSearchStay(staySelection, checkIn, checkOut),
              money,
              t,
            )}
          </T>
          {hotel.amenities.length ? (
            <T numberOfLines={1} style={styles.amenities}>
              {hotel.amenities
                .slice(0, 3)
                .map((amenity) => amenity.name)
                .join(" · ")}
            </T>
          ) : null}
          {hotel.freeCancellation ? (
            <T style={styles.freeCancellation}>Hủy miễn phí</T>
          ) : null}
        </View>
      </ControlPressable>
      <View style={styles.compare}>
        <HotelComparisonToggle hotelId={hotel.id} />
      </View>
      <ControlPressable
        accessibilityLabel={
          favorite.saved ? "Bỏ khỏi yêu thích" : "Thêm vào yêu thích"
        }
        accessibilityRole="button"
        accessibilityState={{ selected: favorite.saved, disabled: favorite.pending || favorite.loading }}
        disabled={favorite.pending || favorite.loading}
        onPress={() => {
          if (!favorite.authenticated) router.push("/auth/login");
          else favorite.toggle();
        }}
        style={({ pressed }) => [styles.favorite, pressed && styles.pressed]}
      >
        <T
          weight="bold"
          style={[styles.heart, favorite.saved && styles.heartActive]}
        >
          {favorite.saved ? "♥" : "♡"}
        </T>
      </ControlPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: color.border,
  },
  cardCompact: { width: 286 },
  compare: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  image: { width: "100%", aspectRatio: 1.9, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  imageCompact: { height: 168, aspectRatio: undefined },
  imagePlaceholder: {
    backgroundColor: color.surfaceSubtle,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  placeholderText: { color: colors.muted, textAlign: "center" },
  content: { padding: space.lg, gap: space.xs },
  name: { color: color.foreground, ...typography.heading },
  address: { color: color.muted, fontSize: 13, lineHeight: 18 },
  distance: { color: color.info, fontSize: 13 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  star: { color: color.warning, fontSize: 13 },
  meta: { color: color.muted, fontSize: 13 },
  review: { color: color.muted, fontSize: 12 },
  freeCancellation: { color: color.success, fontSize: 12 },
  price: { color: color.primary, ...typography.body, fontVariant: ["tabular-nums"], marginTop: space.xs },
  amenities: { color: color.success, fontSize: 12 },
  favorite: {
    position: "absolute",
    right: space.md,
    top: space.md,
    width: touchTarget.standard,
    height: touchTarget.standard,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surface,
  },
  heart: { color: color.secondary, fontSize: 24, lineHeight: 28 },
  heartActive: { color: color.danger },
  pressed: { opacity: interaction.pressedOpacity },
});
