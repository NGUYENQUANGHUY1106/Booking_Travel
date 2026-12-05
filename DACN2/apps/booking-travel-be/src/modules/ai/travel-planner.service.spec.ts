import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { TripWeatherService } from '../bookings/trip-weather.service';
import { NearbyPlacesService } from '../hotels/nearby-places.service';
import { generateGeminiJson } from './gemini-json';
import { TravelPlannerService } from './travel-planner.service';

jest.mock('./gemini-json');

describe('TravelPlannerService', () => {
  const booking = {
    status: 'CONFIRMED',
    checkIn: new Date('2026-12-06'),
    checkOut: new Date('2026-12-08'),
    hotelId: 'hotel',
    hotelNameSnapshot: 'Hotel thật',
    hotel: { name: 'Hotel hiện tại' },
  };
  const findFirst = jest.fn();
  const place = {
    id: 'poi',
    name: 'Phố đi bộ',
    distanceMeters: 500,
    category: 'ATTRACTION',
  };
  const nearby = { list: jest.fn() };
  const weather = { forBooking: jest.fn() };
  const complete = jest.mocked(generateGeminiJson);
  const planner = new TravelPlannerService(
    {
      booking: { findFirst },
      userPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService,
    weather as unknown as TripWeatherService,
    nearby as unknown as NearbyPlacesService,
    new ConfigService({
      travelPlanner: { enabled: true, model: 'fixture', apiKey: 'fixture' },
    }),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    findFirst.mockResolvedValue(booking);
    weather.forBooking.mockResolvedValue({ status: 'OUT_OF_RANGE', days: [] });
    nearby.list.mockResolvedValue({ items: [place] });
  });

  it('refuses other users and non-confirmed bookings before external calls', async () => {
    findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...booking, status: 'CANCELLED' });
    await expect(planner.create('booking', 'other', {})).rejects.toMatchObject({
      status: 404,
    });
    await expect(planner.create('booking', 'owner', {})).rejects.toMatchObject({
      status: 409,
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'booking', userId: 'other' } }),
    );
    expect(weather.forBooking).not.toHaveBeenCalled();
    expect(nearby.list).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });

  it('keeps the booking dates and real place metadata', async () => {
    complete.mockResolvedValueOnce({
      slots: [
        { date: '2026-12-06', time: 'PM', placeId: 'poi' },
        { date: '2026-12-07', time: 'AM', placeId: 'NONE' },
        { date: '2026-12-07', time: 'PM', placeId: 'NONE' },
        { date: '2026-12-08', time: 'AM', placeId: 'NONE' },
      ],
    });
    await expect(
      planner.create('booking', 'owner', { budgetVnd: 500_000 }),
    ).resolves.toMatchObject({
      hotelName: 'Hotel thật',
      generatedBy: 'GEMINI',
      budgetVnd: 500_000,
      slots: [
        { date: '2026-12-06', time: 'PM', place },
        { date: '2026-12-07', place: null },
        { date: '2026-12-07', place: null },
        { date: '2026-12-08', time: 'AM' },
      ],
    });
  });

  it('rejects invented place IDs and still offers a basic itinerary without sources', async () => {
    complete.mockResolvedValueOnce({
      slots: [
        { date: '2026-12-06', time: 'PM', placeId: 'invented' },
        { date: '2026-12-07', time: 'AM', placeId: 'NONE' },
        { date: '2026-12-07', time: 'PM', placeId: 'NONE' },
        { date: '2026-12-08', time: 'AM', placeId: 'NONE' },
      ],
    });
    await expect(planner.create('booking', 'owner', {})).resolves.toMatchObject(
      { generatedBy: 'BASIC' },
    );
    nearby.list.mockRejectedValueOnce(new Error('unavailable'));
    weather.forBooking.mockRejectedValueOnce(new Error('timeout'));
    const plan = await planner.create('booking', 'owner', {
      interest: 'BEACH',
    });
    expect(plan.generatedBy).toBe('BASIC');
    expect(plan.slots.every((slot) => slot.place === null)).toBe(true);
  });
});
