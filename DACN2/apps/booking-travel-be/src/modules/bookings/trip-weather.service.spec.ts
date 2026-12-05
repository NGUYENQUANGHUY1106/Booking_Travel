import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import { TripWeatherService } from './trip-weather.service';

describe('TripWeatherService', () => {
  const findFirst = jest.fn();
  const service = () =>
    new TripWeatherService({
      booking: { findFirst },
    } as unknown as PrismaService);
  const booking = {
    status: 'CONFIRMED',
    checkIn: new Date('2026-12-06'),
    checkOut: new Date('2026-12-08'),
    hotel: { latitude: 16.04, longitude: 108.25 },
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-05T19:00:00Z'));
    findFirst.mockReset().mockResolvedValue(booking);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('checks ownership before calling the provider', async () => {
    findFirst.mockResolvedValue(null);
    const fetch = jest.spyOn(globalThis, 'fetch');
    await expect(
      service().forBooking('booking', 'other'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'booking', userId: 'other' } }),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the local date, returns only supplied days and shares a valid cache by hotel location', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        daily: {
          time: ['2026-12-06', '2026-12-07', '2026-12-08'],
          temperature_2m_min: [20, 21, null],
          temperature_2m_max: [26, 27, null],
          precipitation_probability_max: [70, 0, null],
          weather_code: [61, 0, null],
        },
      }),
    );
    const weather = service();
    await expect(weather.forBooking('booking', 'user')).resolves.toMatchObject({
      status: 'PARTIAL',
      timezone: 'Asia/Ho_Chi_Minh',
      days: [
        { date: '2026-12-06', rainProbability: 70 },
        { date: '2026-12-07', rainProbability: 0 },
      ],
    });
    await weather.forBooking('other-booking', 'user');
    expect(fetch).toHaveBeenCalledTimes(1);
    const [request] = fetch.mock.calls[0];
    expect(request instanceof URL && request.searchParams.get('timezone')).toBe(
      'Asia/Ho_Chi_Minh',
    );
  });

  it('handles missing coordinates, dates outside the forecast and provider outages', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('timeout'));
    const weather = service();
    findFirst.mockResolvedValueOnce({
      ...booking,
      hotel: { ...booking.hotel, latitude: null },
    });
    await expect(weather.forBooking('booking', 'user')).resolves.toMatchObject({
      status: 'NO_LOCATION',
    });
    findFirst.mockResolvedValueOnce({
      ...booking,
      checkIn: new Date('2027-01-01'),
      checkOut: new Date('2027-01-02'),
    });
    await expect(weather.forBooking('booking', 'user')).resolves.toMatchObject({
      status: 'OUT_OF_RANGE',
    });
    expect(fetch).not.toHaveBeenCalled();
    await expect(weather.forBooking('booking', 'user')).resolves.toMatchObject({
      status: 'UNAVAILABLE',
      days: [],
    });
  });
});
