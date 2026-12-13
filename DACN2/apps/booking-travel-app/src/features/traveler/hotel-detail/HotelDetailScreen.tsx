import { color, radius, semantic, space, touchTarget, typography } from "@/theme";
import { ControlPressable } from "@/components/control";
import { RoomWatchForm } from '../RoomWatchesScreen';
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator } from '@/components/feedback';
import {
  ScrollView,
  Share,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";

import { StartConversationButton } from "@/features/chat";
import { useFavoriteHotel } from "@/features/favorites";
import { dateLabel, nights } from "../data";
import { usePublicHotel } from "../public-hotels";
import { usePublicRooms } from "../rooms/api";
import type { PublicRoom } from "../rooms/types";
import { useTrackTravelHistory } from '../travel-history';
import { useTravelerStore } from "../store";
import { confirmedStayForHotel } from "../stay-context";
import { colors } from "../theme";
import { EmptyState, SectionTitle, T, go, goBack } from "../ui";
import { BookingBottomBar } from "./BookingBottomBar";
import { HotelImageGallery } from "./HotelImageGallery";
import { HotelLocationSection } from "./HotelLocationSection";
import { HotelRoomList } from "./HotelRoomList";
import { NearbyPlacesPreview } from './NearbyPlacesPreview';
import { ReviewSummaryCard } from '@/features/ai-review-summary/ReviewSummaryCard';
import { PublicHotelReviews } from '../LiveReviewScreens';

export function HotelDetailScreen({ hotelId }: { hotelId: string }) {
  const query = usePublicHotel(hotelId);
  const favorite = useFavoriteHotel(hotelId);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { reviewId } = useLocalSearchParams<{ reviewId?: string }>();
  const [reviewsY, setReviewsY] = useState<number>();
  const [focusedReviewY, setFocusedReviewY] = useState<number>();
  const jumpedToReview = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (reviewId && reviewsY != null && focusedReviewY != null && jumpedToReview.current !== reviewId) {
      jumpedToReview.current = reviewId;
      scrollRef.current?.scrollTo({ y: reviewsY + focusedReviewY, animated: true });
    }
  }, [reviewId, reviewsY, focusedReviewY]);
  const [roomSectionY, setRoomSectionY] = useState(0);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [amenitiesExpanded, setAmenitiesExpanded] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<string>();
  const [selectedRate, setSelectedRate] = useState<string>();
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const checkIn = useTravelerStore((state) => state.checkIn);
  const checkOut = useTravelerStore((state) => state.checkOut);
  const staySelection = useTravelerStore((state) => state.staySelection);
  const activeHotelId = useTravelerStore((state) => state.selectedHotelId);
  const rooms = useTravelerStore((state) => state.rooms);
  const adults = useTravelerStore((state) => state.adults);
  const children = useTravelerStore((state) => state.children);
  const validStay = confirmedStayForHotel(
    staySelection,
    checkIn,
    checkOut,
    activeHotelId,
    hotelId,
  );
  const roomsQuery = usePublicRooms(
    hotelId,
    validStay ? checkIn : "",
    validStay ? checkOut : "",
    rooms,
    adults,
    children,
  );
  const selectedRoom = roomsQuery.data?.find(
    (room) => room.id === selectedRoomId && room.availability?.canBook,
  );
  const selectHotel = useTravelerStore((state) => state.selectHotel);
  const selectRoom = useTravelerStore((state) => state.selectRoom);
  const hotel = query.isError ? undefined : query.data;
  useTrackTravelHistory(undefined, hotel?.id, hotel?.name);

  const chooseRoom = (room: PublicRoom) => {
    if (!validStay) {
      selectHotel(hotelId);
      selectRoom(room.name, room.id);
      go("dates", { hotelId, roomId: room.id });
      return;
    }
    if (!room.availability?.canBook) return;
    setSelectedRoomId(room.id);
    setSelectedRate(room.availability.rateSummary.totalRoomAmount);
    setAvailabilityMessage("");
    selectHotel(hotelId);
    selectRoom(
      room.name,
      room.id,
      Number(room.availability.rateSummary.minPricePerNight),
    );
  };
  const continueBooking = async () => {
    if (!validStay) {
      go("dates", { hotelId });
      return;
    }
    if (!roomsQuery.data?.some((room) => room.availability?.canBook)) return;
    if (!selectedRoom) {
      scrollRef.current?.scrollTo({
        y: Math.max(0, roomSectionY - 20),
        animated: true,
      });
      return;
    }
    const fresh = await roomsQuery.refetch();
    if (fresh.isError || !fresh.data) {
      setAvailabilityMessage(
        "Không kiểm tra lại được phòng trống. Kiểm tra kết nối và thử lại.",
      );
      return;
    }
    const latest = fresh.data.find((room) => room.id === selectedRoom.id);
    if (!latest?.availability?.canBook) {
      setAvailabilityMessage(
        "Phòng vừa hết hoặc không đủ cho kỳ này. Vui lòng chọn phòng hoặc ngày khác.",
      );
      return;
    }
    if (latest.availability.rateSummary.totalRoomAmount !== selectedRate) {
      setSelectedRate(latest.availability.rateSummary.totalRoomAmount);
      selectRoom(
        latest.name,
        latest.id,
        Number(latest.availability.rateSummary.minPricePerNight),
      );
      setAvailabilityMessage(
        "Giá phòng vừa thay đổi. Hãy kiểm tra giá mới rồi bấm tiếp tục lần nữa.",
      );
      return;
    }
    setAvailabilityMessage("");
    selectRoom(
      latest.name,
      latest.id,
      Number(latest.availability.rateSummary.minPricePerNight),
    );
    go("booking-review", { hotelId, roomId: latest.id });
  };

  if (query.isPending) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
        <T style={styles.muted}>Đang tải dữ liệu khách sạn...</T>
      </SafeAreaView>
    );
  }
  if (query.isError || !hotel) {
    return (
      <SafeAreaView style={styles.center}>
        <EmptyState
          action="Thử lại"
          detail="Khách sạn không tồn tại, đã ngừng công khai hoặc kết nối máy chủ đang gián đoạn."
          onPress={() => void query.refetch()}
          title="Không tải được khách sạn"
        />
        <ControlPressable accessibilityRole="button" onPress={goBack}>
          <T localized weight="semibold" style={styles.link}>
            Quay lại
          </T>
        </ControlPressable>
      </SafeAreaView>
    );
  }

  const gallery = hotel.gallery ?? [];
  const address = [
    hotel.addressLine,
    hotel.ward,
    hotel.district,
    hotel.city,
    hotel.province,
  ]
    .filter(Boolean)
    .join(", ");
  const visibleAmenities = amenitiesExpanded
    ? hotel.amenities
    : hotel.amenities.slice(0, 6);
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <HotelImageGallery images={gallery} />
          <View style={styles.header}>
            <ControlPressable accessibilityRole="button"
              accessibilityLabel="Quay lại"
              onPress={goBack}
              style={styles.circle}
            >
              <T weight="bold" style={styles.circleText}>
                ‹
              </T>
            </ControlPressable>
            <View style={styles.headerActions}>
              <ControlPressable accessibilityRole="button"
                accessibilityLabel="Chia sẻ khách sạn"
                onPress={() =>
                  void Share.share({
                    message: `${hotel.name}${address ? ` · ${address}` : ""}`,
                  })
                }
                style={styles.circle}
              >
                <T style={styles.circleText}>↗</T>
              </ControlPressable>
              <ControlPressable accessibilityRole="button"
                accessibilityLabel={
                  favorite.saved ? "Bỏ khỏi yêu thích" : "Thêm vào yêu thích"
                }
                disabled={favorite.pending || favorite.loading}
                onPress={() => {
                  if (!favorite.authenticated) router.push("/auth/login");
                  else favorite.toggle();
                }}
                style={styles.circle}
              >
                <T style={[styles.heart, favorite.saved && styles.heartActive]}>
                  {favorite.saved ? "♥" : "♡"}
                </T>
              </ControlPressable>
            </View>
          </View>
        </View>

        <View style={styles.content}>
          <View style={styles.section}>
            <T weight="bold" accessibilityRole="header" style={styles.title}>
              {hotel.name}
            </T>
            <T style={styles.muted}>{address || "Chưa cập nhật địa chỉ"}</T>
            <ControlPressable
              accessibilityRole="button"
              onPress={() => go("dates", { hotelId })}
              style={styles.staySummary}
            >
              <T localized weight="semibold">
                {validStay
                  ? `${dateLabel(checkIn)} – ${dateLabel(checkOut)} · ${nights(checkIn, checkOut)} đêm`
                  : "Chọn ngày lưu trú"}
              </T>
              <T style={styles.link}>
                {validStay
                  ? "Sửa ngày nhận và trả phòng ›"
                  : "Chọn ngày để xem giá và phòng trống ›"}
              </T>
            </ControlPressable>
            <View style={styles.inline}>
              <T weight="semibold" style={styles.star}>
                {hotel.starRating > 0
                  ? `★ ${hotel.starRating} sao`
                  : "Chưa xếp hạng sao"}
              </T>
              <T style={styles.muted}>· Chưa có dữ liệu đánh giá từ khách</T>
            </View>
          </View>

          <View style={styles.section}>
            <SectionTitle title="Giới thiệu" />
            <T
              numberOfLines={descriptionExpanded ? undefined : 4}
              style={styles.body}
            >
              {hotel.description ||
                "Khách sạn chưa cập nhật nội dung giới thiệu."}
            </T>
            {hotel.description && hotel.description.length > 180 ? (
              <ControlPressable accessibilityRole="button"
                onPress={() => setDescriptionExpanded((value) => !value)}
              >
                <T localized weight="semibold" style={styles.link}>
                  {descriptionExpanded ? "Thu gọn" : "Xem thêm"}
                </T>
              </ControlPressable>
            ) : null}
          </View>

          <View style={styles.section}>
            <SectionTitle
              title="Tiện nghi"
              action={
                hotel.amenities.length > 6
                  ? amenitiesExpanded
                    ? "Thu gọn"
                    : "Xem tất cả"
                  : undefined
              }
              onPress={() => setAmenitiesExpanded((value) => !value)}
            />
            {visibleAmenities.length ? (
              <View style={styles.amenityGrid}>
                {visibleAmenities.map((amenity) => (
                  <View key={amenity.id} style={styles.amenity}>
                    <View style={styles.amenityIcon}>
                      <T weight="bold" style={styles.amenityIconText}>
                        ✓
                      </T>
                    </View>
                    <T style={styles.amenityText}>{amenity.name}</T>
                  </View>
                ))}
              </View>
            ) : (
              <T style={styles.muted}>Khách sạn chưa công bố tiện nghi.</T>
            )}
          </View>

          <View
            onLayout={(event) => setRoomSectionY(event.nativeEvent.layout.y)}
            style={styles.section}
          >
            <View style={styles.staySummary}>
              <T weight="semibold">
                {validStay
                  ? `${dateLabel(checkIn)} – ${dateLabel(checkOut)} · ${nights(checkIn, checkOut)} đêm`
                  : "Chưa chọn ngày lưu trú"}
              </T>
              <T style={styles.muted}>
                {adults} người lớn · {children} trẻ em · {rooms} phòng
              </T>
              <View style={styles.stayActions}>
                <ControlPressable
                  accessibilityRole="button"
                  onPress={() => go("dates", { hotelId })}
                  style={styles.stayAction}
                >
                  <T localized style={styles.link}>
                    {validStay ? "Sửa ngày" : "Chọn ngày"}
                  </T>
                </ControlPressable>
                <ControlPressable
                  accessibilityRole="button"
                  onPress={() => go("guests", { hotelId })}
                  style={styles.stayAction}
                >
                  <T style={styles.link}>Sửa khách và phòng</T>
                </ControlPressable>
              </View>
            </View>
            <SectionTitle
              title={validStay ? "Phòng còn trống" : "Hạng phòng đang mở bán"}
              action="Xem tất cả"
              onPress={() => go("rooms", { hotelId })}
            />
            {validStay &&
            roomsQuery.data?.length &&
            !roomsQuery.data.some((room) => room.availability?.canBook) ? (
              <View style={styles.soldOutNotice}>
                <T>
                  Không còn hạng phòng phù hợp cho ngày và số khách đã chọn.
                </T>
                <ControlPressable accessibilityRole="button" onPress={() => go("dates", { hotelId })}>
                  <T localized style={styles.link}>Đổi ngày lưu trú</T>
                </ControlPressable>
              </View>
            ) : null}
            {roomsQuery.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : roomsQuery.isError ? (
              <EmptyState
                title="Không tải được danh sách phòng"
                detail="Vui lòng thử lại hoặc chọn ngày lưu trú khác."
                action="Thử lại"
                onPress={() => void roomsQuery.refetch()}
              />
            ) : (
              <HotelRoomList
                hasStay={validStay}
                onDetail={(room) =>
                  go("room-detail", { hotelId, roomId: room.id })
                }
                onSelect={chooseRoom}
                rooms={roomsQuery.data ?? []}
                selectedId={selectedRoomId}
              />
            )}
            {availabilityMessage ? (
              <T accessibilityRole="alert" style={styles.availabilityError}>
                {availabilityMessage}
              </T>
            ) : null}
          </View>

          <View style={styles.section}>
            <SectionTitle title="Vị trí" />
            <HotelLocationSection hotel={hotel} />
            <StartConversationButton hotelId={hotel.id} />
          </View>

          <RoomWatchForm hotelId={hotelId} validStay={validStay} priceAvailable={true} />
          <NearbyPlacesPreview hotelId={hotel.id} />

          <View style={styles.section} onLayout={(event) => setReviewsY(event.nativeEvent.layout.y)}>
            <SectionTitle title="Đánh giá của khách" />
            {hotel.reviewScore != null ? <T weight="semibold">
              {hotel.reviewScore.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/10 · {hotel.reviewCount} đánh giá
            </T> : null}
            <ReviewSummaryCard hotelId={hotel.id} />
            <PublicHotelReviews hotelId={hotel.id} focusedId={reviewId} onFocusedLayout={setFocusedReviewY} />
          </View>

          <View style={styles.section}>
            <SectionTitle title="Chính sách lưu trú" />
            <PolicyRow
              label="Nhận phòng"
              value={hotel.checkInTime ? `Từ ${hotel.checkInTime}` : null}
            />
            <PolicyRow
              label="Trả phòng"
              value={hotel.checkOutTime ? `Trước ${hotel.checkOutTime}` : null}
            />
            <PolicyRow
              label="Hủy phòng"
              value={hotel.policy?.cancellationPolicy ?? null}
            />
            <PolicyRow
              label="Quy định khác"
              value={hotel.policy?.houseRules ?? null}
            />
          </View>
        </View>
      </ScrollView>
      <BookingBottomBar
        currency={selectedRoom?.currency ?? hotel.currency}
        disabled={
          validStay &&
          (!roomsQuery.data?.some((room) => room.availability?.canBook) ||
            roomsQuery.isFetching)
        }
        needsDates={!validStay}
        onPress={() => void continueBooking()}
        price={
          validStay
            ? (selectedRoom?.availability?.rateSummary.minPricePerNight ??
              roomsQuery.data?.find((room) => room.availability?.canBook)
                ?.availability?.rateSummary.minPricePerNight ??
              null)
            : hotel.minPricePerNight
        }
        roomSelected={Boolean(selectedRoom)}
      />
    </SafeAreaView>
  );
}

function PolicyRow({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.policyRow}>
      <T weight="semibold" style={styles.policyLabel}>
        {label}
      </T>
      <T style={styles.policyValue}>{value || "Chưa có thông tin"}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.background },
  center: {
    flex: 1,
    gap: 16,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  scroll: { width: "100%", maxWidth: 960, alignSelf: "center", paddingBottom: space.xxxl },
  header: {
    position: "absolute",
    left: 14,
    right: 14,
    top: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerActions: { flexDirection: "row", gap: 10 },
  circle: {
    width: touchTarget.standard,
    height: touchTarget.standard,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surface,
  },
  circleText: { color: color.primary, fontSize: 24 },
  heart: { color: color.secondary, fontSize: 26 },
  heartActive: { color: color.danger },
  content: { padding: space.lg, gap: space.xxl, width: "100%", maxWidth: 760, alignSelf: "center" },
  section: { gap: space.md },
  staySummary: {
    padding: 12,
    gap: space.xs,
    borderRadius: radius.lg,
    borderLeftWidth: 2,
    borderLeftColor: color.accent,
    backgroundColor: color.surfaceSubtle,
  },
  stayActions: { flexDirection: "row", flexWrap: "wrap", columnGap: space.lg },
  stayAction: { minHeight: touchTarget.compact, justifyContent: "center" },
  soldOutNotice: {
    padding: 12,
    gap: 6,
    borderRadius: 12,
    backgroundColor: semantic.danger.surface,
  },
  title: { color: color.primary, ...typography.hero, fontFamily: typography.family.display },
  muted: { color: colors.muted, lineHeight: 20 },
  body: { color: color.foreground, ...typography.body },
  inline: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
  },
  star: { color: color.accentText },
  link: { color: colors.primary },
  availabilityError: {
    color: colors.error,
    backgroundColor: semantic.danger.surface,
    padding: 12,
    borderRadius: 10,
  },
  amenityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  amenity: {
    width: "48%",
    minHeight: 48,
    padding: 9,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: color.surfaceSubtle,
  },
  amenityIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.primarySoft,
  },
  amenityIconText: { color: colors.primary },
  amenityText: { flex: 1, fontSize: 13 },
  notice: { padding: 16, gap: 5, borderRadius: 14, backgroundColor: color.surfaceSubtle },
  policyRow: {
    paddingVertical: 10,
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  policyLabel: { fontSize: 13 },
  policyValue: { color: color.muted, ...typography.label },
});
