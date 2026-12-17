import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { BookingsService } from '../../bookings/bookings.service';
import { HotelsService } from '../../hotels/hotels.service';
import { RoomsService } from '../../rooms/rooms.service';
import { todayInVietnam } from '../../rooms/inventory';
import { TravelLocalProvider } from './local-provider';
import { plusDays } from './slots';
import { TravelChatService } from './travel-chat.service';

describe('Travel chat tool execution', () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
  });
  const hotels = { search: jest.fn() };
  const bookings = { quote: jest.fn() };
  const plan = jest.fn();
  const compose = jest.fn();
  const create = jest.fn();
  const findFirst = jest.fn();
  const updateMany = jest.fn<
    Promise<{ count: number }>,
    [{ data: { context: unknown } }]
  >();
  let service: TravelChatService;

  beforeEach(async () => {
    // The mocked plan/compose tools exercise the planner, independent of the developer's chat provider.
    process.env = { ...env, AI_TRAVEL_CHAT_PROVIDER: 'ollama' };
    jest.resetAllMocks();
    create.mockResolvedValue({ id: 'guest-conversation' });
    updateMany.mockResolvedValue({ count: 1 });
    const module = await Test.createTestingModule({
      providers: [
        TravelChatService,
        { provide: HotelsService, useValue: hotels },
        { provide: BookingsService, useValue: bookings },
        { provide: RoomsService, useValue: {} },
        { provide: TravelLocalProvider, useValue: { plan, compose } },
        {
          provide: PrismaService,
          useValue: { aiConversation: { create, findFirst, updateMany } },
        },
      ],
    }).compile();
    service = module.get(TravelChatService);
  });

  it.each([
    'iPhone 17 giá bao nhiêu?',
    'Laptop này có trả góp ở Huế được không?',
  ])(
    'declines electronics shopping in a food conversation: %s',
    async (message) => {
      const context = {
        kind: 'travel-chat-v1',
        revision: 1,
        slots: { destination: 'Huế' },
        rooms: [],
        dialogue: [{ question: 'Huế có đặc sản gì?', answer: 'Bún bò Huế.' }],
      };
      findFirst.mockResolvedValue({ id: 'food-conversation', context });
      const answer = await service.message({
        message,
        clientMessageId: randomUUID(),
        conversationId: 'food-conversation',
        guestToken: randomUUID(),
      });
      expect(answer).toMatchObject({
        intent: 'OUT_OF_SCOPE',
        engineStatus: 'guarded',
        slots: context.slots,
      });
      expect(answer.text).toContain(
        'Mình chỉ được cấu hình để hỗ trợ Booking Travel',
      );
      expect(answer.sources).toBeUndefined();
      expect(plan).not.toHaveBeenCalled();
      expect(compose).not.toHaveBeenCalled();
      expect(updateMany.mock.lastCall?.[0].data.context).toMatchObject({
        dialogue: context.dialogue,
      });
    },
  );

  it.each(['outside', 'unclear'])(
    'ignores a model tool for scope %s',
    async (scope) => {
      plan.mockResolvedValue({
        value: {
          scope,
          tools: ['searchRestaurants'],
          update: { destination: 'Huế' },
        },
        tokens: { input: 30, output: 20 },
      });
      const answer = await service.message({
        message: 'Đội nào vô địch giải bóng đá?',
        clientMessageId: randomUUID(),
      });
      expect(answer.tools).toEqual([]);
      expect(answer.slots).toEqual({});
      expect(answer.sources).toBeUndefined();
      expect(answer.text).toContain(
        'Mình chỉ được cấu hình để hỗ trợ Booking Travel',
      );
      expect(compose).not.toHaveBeenCalled();
    },
  );

  it('keeps travel questions about personal electronics in scope', async () => {
    plan.mockResolvedValue({
      value: { scope: 'travel', tools: ['searchTransport'] },
      tokens: { input: 30, output: 20 },
    });
    const answer = await service.message({
      message: 'Mang iPhone trong hành lý xách tay có tính phí bao nhiêu?',
      clientMessageId: randomUUID(),
    });
    expect(plan).toHaveBeenCalledTimes(1);
    expect(answer.intent).toBe('TRANSPORT_ADVICE');
  });

  it('reports a failed availability read and still provides sources from a separate tool', async () => {
    const checkIn = plusDays(todayInVietnam(), 5);
    const checkOut = plusDays(checkIn, 2);
    plan.mockResolvedValue({
      value: {
        scope: 'travel',
        tools: ['searchHotels', 'searchAttractions'],
        update: {
          destination: 'Đà Nẵng',
          checkIn,
          checkOut,
          adults: 2,
        },
      },
      tokens: { input: 30, output: 20 },
    });
    compose.mockResolvedValue(null);
    hotels.search.mockRejectedValue(new Error('database unavailable'));
    const answer = await service.message({
      message: `Cho mình chỗ ở và nơi đi chơi ở Đà Nẵng từ ${checkIn} đến ${checkOut} cho 2 người`,
      clientMessageId: randomUUID(),
    });
    expect(answer.text).toContain('Chưa tra được phòng từ hệ thống');
    expect(
      answer.sources?.some(({ destination }) => destination === 'Đà Nẵng'),
    ).toBe(true);
    expect(answer.engineStatus).toBe('degraded');
    expect(bookings.quote).not.toHaveBeenCalled();
  });

  it('requires the UI confirmation path when a guest mentions a booking', async () => {
    plan.mockResolvedValue({
      value: { scope: 'travel', tools: ['prepareBooking'], update: {} },
      tokens: { input: 30, output: 20 },
    });
    const answer = await service.message({
      message: 'Mình đặt một chỗ trước được không?',
      clientMessageId: randomUUID(),
    });
    expect(answer.rooms).toEqual([]);
    expect(answer.booking).toBeUndefined();
    expect(bookings.quote).not.toHaveBeenCalled();
  });

  it('routes a short hotel query to availability without generating attractions', async () => {
    const answer = await service.message({
      message: 'Khách sạn đẹp tại Đà Nẵng',
      clientMessageId: randomUUID(),
    });
    expect(answer).toMatchObject({
      mode: 'direct_search',
      intent: 'SEARCH_HOTEL',
      slots: { destination: 'Đà Nẵng' },
    });
    expect(answer.sources).toBeUndefined();
    expect(plan).not.toHaveBeenCalled();
  });

  it('checks the confirmed dates from the calendar without calling Ollama or creating a booking', async () => {
    const checkIn = plusDays(todayInVietnam(), 5);
    const checkOut = plusDays(checkIn, 2);
    hotels.search.mockResolvedValue({ items: [] });
    const stay = {
      destination: 'Hội An',
      checkIn,
      checkOut,
      adults: 2,
      rooms: 1,
    };
    const input = {
      message: 'Kiểm tra phòng còn trống',
      clientMessageId: randomUUID(),
      stay,
    };
    const answer = await service.message(input);
    expect(answer).toMatchObject({
      mode: 'direct_search',
      engineStatus: 'ready',
      slots: stay,
      rooms: [],
    });
    expect(hotels.search).toHaveBeenCalledWith(expect.objectContaining(stay));
    expect(plan).not.toHaveBeenCalled();
    expect(bookings.quote).not.toHaveBeenCalled();
    await expect(
      service.message({ ...input, stay: { ...stay, checkOut: checkIn } }),
    ).rejects.toThrow('tối đa 30 đêm');
  });

  it.each([
    ['Mình cần đặt phòng và muốn xem các món ăn gần đó.', 'prepareBooking'],
    ['Đi Hội An cùng 4 người thì nên ở đâu và ăn gì?', 'searchHotels'],
  ])('keeps both accommodation and food in %s', async (message, stayTool) => {
    plan.mockResolvedValue({
      value: { scope: 'travel', tools: ['searchRestaurants'] },
      tokens: { input: 30, output: 20 },
    });
    const answer = await service.message({
      message,
      clientMessageId: randomUUID(),
    });
    expect(answer.tools).toEqual([stayTool, 'searchRestaurants']);
    expect(answer.text).toMatch(/ngày nhận và (?:ngày )?trả phòng/);
    expect(answer.booking).toBeUndefined();
    expect(bookings.quote).not.toHaveBeenCalled();
  });
});
