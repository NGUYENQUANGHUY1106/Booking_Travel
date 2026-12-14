import { TravelLocalProvider } from './local-provider';

describe('Cloudflare Workers AI travel chat', () => {
  const originalEnv = process.env;
  const input = {
    today: '2026-12-14',
    message: 'Goi y dia diem tham quan o Hue',
    dialogue: [{ question: 'private conversation', answer: 'private answer' }],
    slots: {},
    previousTools: [],
    roomCount: 0,
    hasBookingContext: true,
  };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      AI_TRAVEL_CHAT_PROVIDER: 'cloudflare',
      AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
      AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN: 'test-token',
    };
    jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it('allows a guest without sending booking context or conversation history', async () => {
    jest.mocked(fetch).mockResolvedValueOnce(
      Response.json({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                scope: 'travel',
                tools: ['searchAttractions'],
              }),
            },
          },
        ],
      }),
    );
    const result = await new TravelLocalProvider().plan(input);
    expect(result?.mode).toBe('hosted_llm');
    expect(result?.value.tools).toEqual(['searchAttractions']);
    const [url, options] = jest.mocked(fetch).mock.calls[0];
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/' +
        'a'.repeat(32) +
        '/ai/v1/chat/completions',
    );
    expect(options?.body).toContain(input.message);
    expect(options?.body).not.toContain('private conversation');
    expect(options?.body).not.toContain('hasBookingContext');
    expect(options?.body).toContain('"store":false');
  });

  it('keeps sensitive messages local', async () => {
    const result = await new TravelLocalProvider().plan({
      ...input,
      message: 'OTP cua toi la 345678',
    });
    expect(result).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('backs off after a quota response', async () => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const provider = new TravelLocalProvider();
    expect(await provider.plan(input)).toBeNull();
    expect(await provider.plan(input, 'another-user')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects tool calls and unsupported tool names from the model', async () => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            { finish_reason: 'tool_calls', message: { tool_calls: [{}] } },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: '{"scope":"travel","tools":["deleteBooking"]}',
              },
            },
          ],
        }),
      );
    const provider = new TravelLocalProvider();
    expect(await provider.plan(input)).toBeNull();
    expect(await provider.plan(input)).toBeNull();
  });
});
