import { UserRole } from '@prisma/client';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { HotelsService } from '../hotels/hotels.service';
import { HotelRecommendationsService } from './hotel-recommendations.service';

describe('HotelRecommendationsService', () => {
  const preferred = {
    id: 'preferred',
    minPricePerNight: '500000',
    currency: 'VND',
    amenities: [
      { id: 'pool', name: 'Hồ bơi' },
      { id: 'beach', name: 'Giáp biển' },
    ],
    reviewScore: 7,
    reviewCount: 12,
  };
  const topRated = {
    id: 'top-rated',
    minPricePerNight: '1800000',
    currency: 'VND',
    amenities: [],
    reviewScore: 9,
    reviewCount: 40,
  };
  const actor = { id: 'test-user', role: UserRole.USER, permissions: [] };

  function setup() {
    const list = jest.fn().mockResolvedValue([topRated, preferred]);
    const findUnique = jest.fn().mockResolvedValue({
      budgetMin: null,
      budgetMax: 700000,
      currency: 'VND',
      accommodationTypes: [],
      preferredAmenities: ['POOL'],
      preferredAreas: ['BEACHFRONT'],
      tripTypes: [],
    });
    const service = new HotelRecommendationsService(
      { userPreference: { findUnique } } as unknown as PrismaService,
      { list } as unknown as HotelsService,
    );
    return { service, list, findUnique };
  }

  it('selects the best-rated hotel for a guest without fetching preferences', async () => {
    const { service, list, findUnique } = setup();
    const result = await service.list({ limit: 1, search: 'Đà Nẵng' });
    expect(result.mode).toBe('DISCOVERY');
    expect(result.items.map(({ hotel }) => hotel.id)).toEqual([topRated.id]);
    expect(result.items[0]).toMatchObject({
      matchScore: null,
      matchBreakdown: [],
    });
    expect(findUnique).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ search: 'Đà Nẵng' });
  });

  it('uses the current account and explains price, amenity and area matches', async () => {
    const { service, list, findUnique } = setup();
    const result = await service.list({}, actor);
    expect(result.mode).toBe('PERSONALIZED');
    expect(result.items[0].hotel.id).toBe(preferred.id);
    expect(result.items[0].matchScore).toBe(100);
    expect(result.items[0].matchBreakdown).toMatchObject([
      { code: 'BUDGET', points: 5, maxPoints: 5 },
      { code: 'AMENITIES', points: 2, maxPoints: 2 },
      { code: 'AREA', points: 2, maxPoints: 2 },
    ]);
    expect(result.items[0].reasons).toEqual([
      'Giá phòng từ phù hợp với ngân sách đã chọn',
      'Có tiện nghi bạn chọn: Hồ bơi',
      'Phù hợp khu vực bạn chọn: Giáp biển',
    ]);
    expect(result.items[1].reasons).toEqual([
      'Xếp hạng theo điểm và số lượt đánh giá',
    ]);
    expect(result.items[1].matchScore).toBe(0);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: actor.id } }),
    );
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('compares the stay price per room per night, without counting the same amenity twice', async () => {
    const { service, list, findUnique } = setup();
    list.mockResolvedValue([
      {
        ...preferred,
        stayPriceFrom: '3200000',
        amenities: [{ name: 'Wi-Fi' }],
      },
    ]);
    const preferences = (await findUnique()) as {
      budgetMax: number;
      preferredAmenities: string[];
    };
    findUnique.mockResolvedValue({
      ...preferences,
      preferredAmenities: ['WIFI', 'POOL'],
      preferredAreas: [],
      tripTypes: ['BUSINESS'],
    });
    const { items } = await service.list(
      { checkIn: '2030-04-01', checkOut: '2030-04-03', rooms: 2 },
      actor,
    );
    expect(items[0].matchScore).toBe(22);
    expect(items[0].matchBreakdown).toMatchObject([
      { code: 'BUDGET', points: 0, maxPoints: 5 },
      { code: 'AMENITIES', points: 2, maxPoints: 4 },
    ]);
  });

  it('does not grant a perfect score when additional selected amenities are missing', async () => {
    const { service, list, findUnique } = setup();
    list.mockResolvedValue([
      {
        ...preferred,
        amenities: ['Wi-Fi', 'Hồ bơi', 'Bữa sáng'].map((name) => ({ name })),
      },
    ]);
    findUnique.mockResolvedValue({
      budgetMin: null,
      budgetMax: null,
      currency: 'VND',
      accommodationTypes: [],
      preferredAmenities: ['WIFI', 'POOL', 'BREAKFAST', 'GYM'],
      preferredAreas: [],
      tripTypes: [],
    });
    const { items } = await service.list({}, actor);
    expect(items[0].matchScore).toBe(75);
    expect(items[0].matchBreakdown).toMatchObject([
      { code: 'AMENITIES', points: 6, maxPoints: 8 },
    ]);
  });
});
