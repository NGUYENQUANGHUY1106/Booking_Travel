import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { BookingsService } from '../../bookings/bookings.service';
import { HotelsService } from '../../hotels/hotels.service';
import { RoomsService } from '../../rooms/rooms.service';
import { TravelLocalProvider } from './local-provider';
import { TravelChatService } from './travel-chat.service';

describe('Knowledge-first Cloudflare travel advice', () => {
  const originalEnv = process.env;
  const ask = (message: string) =>
    service.message({ message, clientMessageId: randomUUID() });
  let service: TravelChatService;
  let provider: TravelLocalProvider;
  const completion = (text: string, scope = 'travel') =>
    Response.json({
      choices: [
        {
          finish_reason: 'stop',
          message: { content: JSON.stringify({ scope, text }) },
        },
      ],
      usage: { prompt_tokens: 45, completion_tokens: 50 },
    });

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      AI_TRAVEL_CHAT_PROVIDER: 'cloudflare',
      AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
      AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN: 'test-token',
    };
    jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('Unexpected network request'));
    const module = await Test.createTestingModule({
      providers: [
        TravelChatService,
        TravelLocalProvider,
        { provide: HotelsService, useValue: {} },
        { provide: RoomsService, useValue: {} },
        { provide: BookingsService, useValue: {} },
        {
          provide: PrismaService,
          useValue: {
            aiConversation: {
              create: jest.fn().mockResolvedValue({ id: 'test-session' }),
            },
          },
        },
      ],
    }).compile();
    service = module.get(TravelChatService);
    provider = module.get(TravelLocalProvider);
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it.each([
    'lịch trình đà nẵng 2 ngày 3 đêm',
    'Đà Nẵng có gì chơi?',
    'Huế có đặc sản gì?',
    'Hội An ăn gì?',
  ])('uses only public catalog entries for %s', async (message) => {
    const result = await ask(message);
    expect(result.mode).toBe('retrieval_only');
    expect(result.engineStatus).toBe('ready');
    expect(result.sources?.length).toBeGreaterThan(0);
    if (message.includes('lịch trình'))
      expect(result.itinerary).toHaveLength(2);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('answers Hanoi with one Cloudflare request and reuses only the validated text', async () => {
    const message = 'lịch trình đi hà nội 3 ngày 2 đêm';
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(
        completion('Ngày 1: Hồ Gươm. Ngày 2: Văn Miếu. Ngày 3: Hồ Tây.'),
      );
    const result = await ask(message);
    expect(result).toMatchObject({
      generated: true,
      mode: 'hosted_llm',
      engineStatus: 'ready',
      usage: { input: 45, output: 50 },
    });
    expect(result.text).toContain('tham khảo');
    expect(result.text).toContain('Hồ Gươm');
    expect(result.sources).toBeUndefined();
    expect(result.rooms).toBeUndefined();
    expect(result.booking).toBeUndefined();
    const cached = await ask(message);
    expect(cached.text).toBe(result.text);
    expect(cached.usage).toEqual({ input: 0, output: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);
    const payload = jest.mocked(fetch).mock.calls[0][1]?.body;
    if (typeof payload !== 'string') throw new Error('Expected a JSON request');
    const body = JSON.parse(payload) as { messages: { content: string }[] };
    expect(JSON.parse(body.messages[1].content)).toEqual({
      message,
      destination: 'Hà Nội',
    });
  });

  it.each([
    'Đà Lạt có món gì ngon?',
    'Du lịch Nhật Bản cần chuẩn bị gì?',
    'Đà Nẵng có gì chơi khi trời mưa?',
    'Lịch trình Huế 8 ngày',
  ])(
    'asks for advice when a catalog match is missing or insufficient: %s',
    async (message) => {
      jest.mocked(fetch).mockResolvedValueOnce(completion('Gợi ý từ mô hình.'));
      const result = await ask(message);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(result.text).toContain('Gợi ý từ mô hình.');
      expect(result.sources).toBeUndefined();
    },
  );

  it.each([
    'Thời tiết Hà Nội hôm nay?',
    'Giá vé tham quan Huế?',
    'Tôi đặt phòng của tôi đã xác nhận chưa?',
    'Đà Nẵng có gì chơi? OTP 123456',
    'Viết code Python',
    'Cách lập trình Python?',
    'Thanh toán qua SePay như thế nào?',
    'Tìm khách sạn ở Đà Nẵng',
  ])(
    'does not send restricted or deterministic requests: %s',
    async (message) => {
      const answer = await ask(message);
      expect(answer.generated).not.toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('finds an explicitly named place without paying for a planning request', async () => {
    const result = await ask('Biển Mỹ Khê có gì chơi?');
    expect(result.sources?.map((source) => source.title)).toEqual([
      'Biển Mỹ Khê',
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('expires successful answers after one hour', async () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(completion('Đi bộ quanh hồ.'))
      .mockResolvedValueOnce(completion('Thử tham quan bảo tàng.'));
    const first = await ask('Hà Nội có gì chơi?');
    clock.mockReturnValue(now + 3_600_001);
    const next = await ask('Hà Nội có gì chơi?');
    expect(first.text).not.toBe(next.text);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    'Đã thanh toán 500.000 VND.',
    'Khách sạn còn 3 phòng.',
    'Giá từ 800000.',
  ])('rejects untrusted output: %s', async (unsafe) => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(completion(unsafe))
      .mockResolvedValueOnce(completion('Nên đi bộ quanh Hồ Tây.'));
    const first = await ask('Hà Nội có gì chơi?');
    expect(first.engineStatus).toBe('degraded');
    expect(first.text).not.toContain(unsafe);
    expect((await ask('Hà Nội có gì chơi?')).text).toContain('Hồ Tây');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent requests and isolates destinations', async () => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(completion('Hồ Tây'))
      .mockResolvedValueOnce(completion('Bến Nhà Rồng'));
    const first = await Promise.all([
      provider.advise('Đi đâu?', 'Hà Nội'),
      provider.advise('Đi đâu?', 'Hà Nội'),
    ]);
    expect(first[0]?.value.text).toBe('Hồ Tây');
    expect(first[1]?.value.text).toBe('Hồ Tây');
    expect((await provider.advise('Đi đâu?', 'Hồ Chí Minh'))?.value.text).toBe(
      'Bến Nhà Rồng',
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('returns a safe answer when the service is down', async () => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const result = await ask('Hà Nội có gì chơi?');
    expect(result.engineStatus).toBe('degraded');
    expect(result.text).toContain('thử lại');
    expect(result.sources).toBeUndefined();
    expect(result.generated).not.toBe(true);
  });
});
