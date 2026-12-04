import { ConfigService } from '@nestjs/config';
import { HotelsService } from '../hotels/hotels.service';
import { HotelComparisonInsightService } from './hotel-comparison-insight.service';

type Hotel = Awaited<ReturnType<HotelsService['compare']>>['hotels'][number];
const first: Hotel = {
  id: 'first',
  name: 'Khách sạn A',
  address: '',
  coverImageUrl: null,
  starRating: 3,
  reviewScore: null,
  reviewCount: 0,
  amenities: [{ id: 'wifi', name: 'Wi-Fi' }],
  cancellationPolicy: null,
  freeCancellation: false,
  available: false,
  price: null,
  currency: null,
};
const second: Hotel = {
  ...first,
  id: 'second',
  name: 'Khách sạn B',
  address: '10 Nguyễn Văn Thoại',
  available: true,
  reviewScore: 9,
  reviewCount: 4,
  cancellationPolicy: 'Hủy miễn phí trước ngày nhận phòng',
  freeCancellation: true,
  price: '1200000',
  currency: 'VND',
};

describe('HotelComparisonInsightService', () => {
  const compare = jest.fn<
    ReturnType<HotelsService['compare']>,
    Parameters<HotelsService['compare']>
  >();
  const hotels = { compare } as unknown as HotelsService;
  const config = (enabled: boolean) =>
    new ConfigService({
      hotelComparison: { enabled, model: 'gemini-test', apiKey: 'test-key' },
    });
  const query = {
    hotelIds: 'first,second',
    checkIn: '2030-01-01',
    checkOut: '2030-01-02',
  };

  beforeEach(() =>
    compare.mockResolvedValue({ hotels: [first, second], unavailableIds: [] }),
  );
  afterEach(() => jest.restoreAllMocks());

  const providerResponse = (data: object) =>
    Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }],
    });

  it('explains missing data and prioritizes a hotel with inventory and a known price', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const result = await new HotelComparisonInsightService(
      hotels,
      config(false),
    ).explain({ ...query, priority: 'PRICE' });
    expect(fetch).not.toHaveBeenCalled();
    expect(compare).toHaveBeenCalledWith(query);
    expect(result).toMatchObject({
      source: 'DATABASE',
      model: null,
      priorityHotelIds: ['second'],
    });
    expect(result.sections[0]).toMatchObject({
      criterion: 'PRICE',
      facts: [
        'Chưa có dữ liệu giá',
        expect.stringContaining('1.200.000') as string,
      ],
    });
    expect(
      result.sections.find(({ criterion }) => criterion === 'LOCATION')?.facts,
    ).toEqual(['Chưa có dữ liệu địa chỉ', '10 Nguyễn Văn Thoại']);
  });

  it('uses Gemini ordering while keeping every number and claim derived from the database', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      providerResponse({
        order: [
          'LOCATION',
          'PRICE',
          'AMENITIES',
          'FLEXIBILITY',
          'RATING',
          'AVAILABILITY',
        ],
        explanation: 'Giá 3.000.000 đồng và cách biển 1 km',
      }),
    );
    const result = await new HotelComparisonInsightService(
      hotels,
      config(true),
    ).explain(query);
    expect(result).toMatchObject({ source: 'GEMINI', model: 'gemini-test' });
    expect(result.sections[0].criterion).toBe('LOCATION');
    expect(JSON.stringify(result)).not.toContain('3.000.000');
    expect(JSON.stringify(result)).not.toContain('1 km');
    const [, init] = fetch.mock.calls[0];
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'test-key' });
    expect(init?.body).not.toContain('Khách sạn A');
  });

  it('falls back when Gemini returns invalid criterion codes or is rate limited', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(providerResponse({ order: ['PRICE', 'PRICE'] }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const service = new HotelComparisonInsightService(hotels, config(true));
    for (const priority of ['FLEXIBILITY', 'RATING'] as const) {
      const result = await service.explain({ ...query, priority });
      expect(result.source).toBe('DATABASE');
      expect(result.sections[0].criterion).toBe(priority);
      expect(result.priorityHotelIds).toEqual(['second']);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not ask Gemini to analyze a selection with fewer than two public hotels', async () => {
    compare.mockResolvedValueOnce({
      hotels: [second],
      unavailableIds: ['first'],
    });
    const fetch = jest.spyOn(globalThis, 'fetch');
    await expect(
      new HotelComparisonInsightService(hotels, config(true)).explain(query),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
