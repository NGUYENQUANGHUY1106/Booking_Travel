import { Injectable } from '@nestjs/common';
import type {
  TravelAmenityPreference,
  TravelAreaPreference,
  TravelTripType,
  UserPreference,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { publicStayDates } from '../rooms/inventory';
import { HotelsService } from '../hotels/hotels.service';
import type { HotelRecommendationQueryDto } from './dto/hotel-recommendation-query.dto';

const AMENITY_NAMES: Record<TravelAmenityPreference, readonly string[]> = {
  WIFI: ['wifi', 'wi-fi', 'wi-fi miễn phí', 'wifi miễn phí', 'free wi-fi'],
  BREAKFAST: ['bữa sáng', 'bao gồm bữa sáng', 'breakfast'],
  POOL: ['hồ bơi', 'bể bơi', 'pool', 'swimming pool'],
  PARKING: ['bãi đỗ xe', 'chỗ đỗ xe', 'parking'],
  SPA: ['spa'],
  GYM: ['gym', 'phòng gym', 'phòng tập', 'fitness center'],
  BEACH: ['bãi biển riêng', 'private beach', 'beach access', 'lối ra bãi biển'],
  AIRPORT_SHUTTLE: ['đưa đón sân bay', 'airport shuttle'],
  PET_FRIENDLY: ['cho phép thú cưng', 'pet friendly', 'pet-friendly'],
  FAMILY_ROOM: ['phòng gia đình', 'family room'],
};
const AREA_NAMES: Record<TravelAreaPreference, readonly string[]> = {
  BEACHFRONT: ['giáp biển', 'sát biển', 'beachfront'],
  CITY_CENTER: ['trung tâm thành phố', 'city center', 'city centre'],
  QUIET: ['khu vực yên tĩnh', 'quiet area'],
  NEAR_AIRPORT: ['gần sân bay', 'near airport'],
  NEAR_ATTRACTIONS: ['gần điểm tham quan', 'near attractions'],
  NIGHTLIFE: ['gần khu vui chơi về đêm', 'near nightlife'],
  LOCAL_CULTURE: ['gần phố cổ', 'near old town'],
  NATURE: ['gần thiên nhiên', 'near nature'],
};
const TRIP_AMENITIES: Partial<Record<TravelTripType, TravelAmenityPreference>> =
  {
    FAMILY: 'FAMILY_ROOM',
    BUSINESS: 'WIFI',
    WELLNESS: 'SPA',
  };

type Hotel = Awaited<ReturnType<HotelsService['list']>>[number];
type Preferences = Pick<
  UserPreference,
  | 'budgetMin'
  | 'budgetMax'
  | 'currency'
  | 'accommodationTypes'
  | 'preferredAmenities'
  | 'preferredAreas'
  | 'tripTypes'
>;

type MatchFactor = {
  code: 'BUDGET' | 'ACCOMMODATION' | 'AMENITIES' | 'AREA' | 'TRIP_TYPE';
  points: number;
  maxPoints: number;
  label: string;
};

const RANKING_CAPS: Partial<Record<MatchFactor['code'], number>> = {
  AMENITIES: 6,
  AREA: 4,
};

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function matchName(names: readonly string[], available: Map<string, string>) {
  return names.map((name) => available.get(normalize(name))).find(Boolean);
}

function matchPreferences(
  hotel: Hotel,
  preference: Preferences | null,
  stayNights?: number,
  roomCount = 1,
) {
  const factors: MatchFactor[] = [];
  if (!preference) return factors;
  const price =
    stayNights && hotel.stayPriceFrom
      ? Number(hotel.stayPriceFrom) / (stayNights * roomCount)
      : hotel.minPricePerNight === null
        ? null
        : Number(hotel.minPricePerNight);
  const amenities = new Map(
    hotel.amenities.map(({ name }) => [normalize(name), name]),
  );

  if (preference.budgetMin !== null || preference.budgetMax !== null) {
    const comparable =
      price !== null &&
      Number.isFinite(price) &&
      hotel.currency === preference.currency;
    const matched =
      comparable &&
      price >= (preference.budgetMin ?? 0) &&
      price <= (preference.budgetMax ?? Infinity);
    const matchLabel = stayNights
      ? 'Giá trung bình mỗi phòng mỗi đêm phù hợp ngân sách'
      : 'Giá phòng từ phù hợp với ngân sách đã chọn';
    factors.push({
      code: 'BUDGET',
      points: matched ? 5 : 0,
      maxPoints: 5,
      label: matched
        ? matchLabel
        : comparable
          ? 'Giá ngoài khoảng ngân sách đã chọn'
          : 'Chưa có giá cùng đơn vị tiền tệ để đối chiếu ngân sách',
    });
  }
  if (preference.accommodationTypes.length) {
    const matched =
      hotel.accommodationType &&
      preference.accommodationTypes.includes(hotel.accommodationType);
    factors.push({
      code: 'ACCOMMODATION',
      points: matched ? 4 : 0,
      maxPoints: 4,
      label: matched
        ? 'Đúng loại chỗ ở bạn đã chọn'
        : 'Chưa xác nhận khớp loại chỗ ở đã chọn',
    });
  }

  const selectedAmenities = preference.preferredAmenities.flatMap((amenity) => {
    const name = matchName(AMENITY_NAMES[amenity], amenities);
    return name ? [name] : [];
  });
  if (preference.preferredAmenities.length) {
    factors.push({
      code: 'AMENITIES',
      points: selectedAmenities.length * 2,
      maxPoints: preference.preferredAmenities.length * 2,
      label: selectedAmenities.length
        ? 'Có tiện nghi bạn chọn: ' + selectedAmenities.join(', ')
        : 'Chưa xác nhận có tiện nghi bạn chọn',
    });
  }
  const selectedAreas = preference.preferredAreas.flatMap((area) => {
    const name = matchName(AREA_NAMES[area], amenities);
    return name ? [name] : [];
  });
  if (preference.preferredAreas.length) {
    factors.push({
      code: 'AREA',
      points: selectedAreas.length * 2,
      maxPoints: preference.preferredAreas.length * 2,
      label: selectedAreas.length
        ? 'Phù hợp khu vực bạn chọn: ' + selectedAreas.join(', ')
        : 'Chưa xác nhận khớp đặc điểm khu vực đã chọn',
    });
  }
  const tripAmenities = preference.tripTypes
    .map((trip) => TRIP_AMENITIES[trip])
    .filter(
      (amenity): amenity is TravelAmenityPreference =>
        !!amenity && !preference.preferredAmenities.includes(amenity),
    );
  if (tripAmenities.length) {
    const name = tripAmenities
      .map((amenity) => matchName(AMENITY_NAMES[amenity], amenities))
      .find(Boolean);
    factors.push({
      code: 'TRIP_TYPE',
      points: name ? 1 : 0,
      maxPoints: 1,
      label: name
        ? name + ' phù hợp với loại chuyến đi của bạn'
        : 'Chưa xác nhận có tiện nghi phù hợp loại chuyến đi',
    });
  }
  return factors;
}

@Injectable()
export class HotelRecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: HotelsService,
  ) {}

  async list(input: HotelRecommendationQueryDto, user?: AuthenticatedUser) {
    const { limit = 6, ...context } = input;
    const stayNights =
      context.checkIn && context.checkOut
        ? publicStayDates(context.checkIn, context.checkOut).length
        : undefined;
    const [candidates, preference] = await Promise.all([
      this.hotels.list(context),
      user
        ? this.prisma.userPreference.findUnique({
            where: { userId: user.id },
            select: {
              budgetMin: true,
              budgetMax: true,
              currency: true,
              accommodationTypes: true,
              preferredAmenities: true,
              preferredAreas: true,
              tripTypes: true,
            },
          })
        : null,
    ]);

    // Weight very small review samples towards the neutral prior.
    const items = candidates
      .map((hotel) => {
        const factors = matchPreferences(
          hotel,
          preference,
          stayNights,
          context.rooms,
        );
        const points = factors.reduce((sum, factor) => sum + factor.points, 0);
        const maxPoints = factors.reduce(
          (sum, factor) => sum + factor.maxPoints,
          0,
        );
        const reasons = factors
          .filter((factor) => factor.points > 0)
          .map((factor) => factor.label);
        // Keep the existing discovery ranking, even when many preferences are selected.
        const rankingPoints = factors.reduce(
          (sum, { code, points }) =>
            sum + Math.min(points, RANKING_CAPS[code] ?? points),
          0,
        );
        const quality =
          hotel.reviewScore === null
            ? 0
            : (hotel.reviewScore * hotel.reviewCount + 7 * 5) /
              (hotel.reviewCount + 5);
        return {
          hotel,
          reasons,
          matchBreakdown: factors,
          matchScore: maxPoints ? Math.round((100 * points) / maxPoints) : null,
          score: rankingPoints + quality * 0.25,
        };
      })
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.hotel.reviewCount - left.hotel.reviewCount ||
          left.hotel.id.localeCompare(right.hotel.id),
      )
      .slice(0, limit);
    return {
      mode: items.some(({ reasons }) => reasons.length)
        ? 'PERSONALIZED'
        : 'DISCOVERY',
      items: items.map(({ hotel, reasons, matchScore, matchBreakdown }) => ({
        matchScore,
        matchBreakdown,
        reasons: reasons.length
          ? reasons
          : hotel.reviewCount > 0
            ? ['Xếp hạng theo điểm và số lượt đánh giá']
            : [],
        hotel: {
          id: hotel.id,
          name: hotel.name,
          addressLine: hotel.addressLine,
          city: hotel.city,
          province: hotel.province,
          latitude: hotel.latitude,
          longitude: hotel.longitude,
          description: hotel.description,
          coverImageUrl: hotel.coverImageUrl,
          accommodationType: hotel.accommodationType,
          starRating: hotel.starRating,
          roomCount: hotel.roomCount,
          minPricePerNight: hotel.minPricePerNight,
          stayPriceFrom: hotel.stayPriceFrom,
          stayNights,
          reviewScore: hotel.reviewScore,
          reviewCount: hotel.reviewCount,
          currency: hotel.currency,
          freeCancellation: hotel.freeCancellation,
          createdAt: hotel.createdAt,
          updatedAt: hotel.updatedAt,
          amenities: hotel.amenities,
        },
      })),
    };
  }
}
