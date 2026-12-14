import { TravelLocalProvider } from './local-provider';
import { knowledge } from './knowledge';

function response(value: object) {
  return Response.json({
    candidates: [
      {
        finishReason: 'STOP',
        content: { parts: [{ text: JSON.stringify(value) }] },
      },
    ],
    usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 15 },
  });
}
const planInput = {
  today: '2026-12-14',
  message: 'Đổi sang Huế từ 2027-01-20 đến 2027-01-22',
  dialogue: [{ question: 'PRIVATE CHAT', answer: 'PRIVATE BOOKING' }],
  slots: { destination: 'Đà Nẵng', adults: 2, rooms: 1 },
  previousTools: ['searchHotels'],
  roomCount: 2,
  hasBookingContext: true,
};

describe('Gemini Travel Chat HTTPS contract', () => {
  const env = process.env;
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  beforeEach(() => {
    process.env = {
      ...env,
      AI_TRAVEL_CHAT_PROVIDER: 'gemini',
      AI_TRAVEL_CHAT_GEMINI_API_KEY: 'fixture',
      AI_TRAVEL_CHAT_GEMINI_PUBLIC_PILOT: 'true',
      AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS: 'pilot',
      AI_TRAVEL_CHAT_GEMINI_RPM: '6',
      AI_TRAVEL_CHAT_GEMINI_RPD: '60',
    };
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('produces a schema-validated plan using travel slots without conversation or account history', async () => {
    fetchMock.mockResolvedValue(
      response({
        scope: 'travel',
        tools: ['checkAvailability'],
        update: { destination: 'Huế' },
      }),
    );
    const result = await new TravelLocalProvider().plan(planInput, 'pilot');
    expect(result).toMatchObject({
      mode: 'hosted_llm',
      value: { tools: ['checkAvailability'] },
    });
    const [[url, options]] = fetchMock.mock.calls;
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
    );
    expect(typeof options?.body).toBe('string');
    const body = JSON.parse(options?.body as string) as {
      generationConfig: {
        responseJsonSchema: { properties: { tools?: object } };
      };
      contents: [{ parts: [{ text: string }] }];
      tools?: unknown[];
    };
    expect(
      body.generationConfig.responseJsonSchema.properties.tools,
    ).toBeDefined();
    const content = body.contents[0].parts[0].text;
    expect(content).toContain('2027-01-20');
    expect(content).not.toMatch(/PRIVATE|hasBookingContext|pilot/);
    expect(body.tools).toBeUndefined();
  });

  it('keeps guests, unsanctioned accounts and sensitive prompts local', async () => {
    const provider = new TravelLocalProvider();
    await expect(provider.plan(planInput)).resolves.toBeNull();
    await expect(provider.plan(planInput, 'unapproved')).resolves.toBeNull();
    await expect(
      provider.plan(
        { ...planInput, message: 'OTP của tôi là 735327' },
        'pilot',
      ),
    ).resolves.toBeNull();
    await expect(
      provider.plan(
        { ...planInput, message: 'Gửi tôi lịch trình qua qa@example.invalid' },
        'pilot',
      ),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an injected tool and accepts composition only with exact public seed sources', async () => {
    const provider = new TravelLocalProvider();
    fetchMock.mockResolvedValueOnce(
      response({ scope: 'travel', tools: ['cancelDirectly'] }),
    );
    await expect(provider.plan(planInput, 'pilot')).resolves.toBeNull();
    const [source] = knowledge;
    const input = {
      message: 'Đi ăn gì ở Đà Nẵng?',
      dialogue: [],
      preferences: {},
      sources: [source],
    };
    await expect(
      provider.compose(
        { ...input, sources: [{ ...source, body: 'secret' }] },
        'pilot',
      ),
    ).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(
      response({ text: 'Ghé điểm tham quan vào buổi chiều.', citations: [1] }),
    );
    await expect(provider.compose(input, 'pilot')).resolves.toMatchObject({
      value: { citations: [1] },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('backs off on 429 and falls back on provider timeout', async () => {
    const provider = new TravelLocalProvider();
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
    );
    await expect(provider.plan(planInput, 'pilot')).resolves.toBeNull();
    await expect(provider.plan(planInput, 'pilot')).resolves.toBeNull();
    fetchMock.mockRejectedValueOnce(
      new DOMException('timed out', 'TimeoutError'),
    );
    await expect(
      new TravelLocalProvider().plan(planInput, 'pilot'),
    ).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('enforces process-wide provider request budget across pilot users', async () => {
    process.env.AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS = 'pilot,another';
    process.env.AI_TRAVEL_CHAT_GEMINI_RPM = '1';
    fetchMock.mockImplementation(() =>
      Promise.resolve(response({ scope: 'travel', tools: ['planTrip'] })),
    );
    const provider = new TravelLocalProvider();
    expect(await provider.plan(planInput, 'pilot')).not.toBeNull();
    expect(await provider.plan(planInput, 'another')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
