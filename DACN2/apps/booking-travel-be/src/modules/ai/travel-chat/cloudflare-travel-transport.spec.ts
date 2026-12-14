import { TravelLocalProvider } from './local-provider';
import { Logger } from '@nestjs/common';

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

  it.each([
    ['ENOTFOUND', 'DNS'],
    ['UND_ERR_CONNECT_TIMEOUT', 'TIMEOUT'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'TLS'],
    ['ECONNRESET', 'CONNECTION'],
  ])(
    'reports %s as %s without logging request details',
    async (code, reason) => {
      const warning = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      jest
        .mocked(fetch)
        .mockRejectedValueOnce(
          new TypeError('request details', { cause: { code } }),
        );

      expect(await new TravelLocalProvider().plan(input)).toBeNull();
      expect(warning).toHaveBeenCalledWith({
        event: 'travel-chat.cloudflare-fallback',
        stage: 'plan',
        reason,
      });
    },
  );

  it('reports a pasted authorization header before making a network request', async () => {
    const warning = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    process.env.AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN = 'Bearer test-token';

    expect(await new TravelLocalProvider().plan(input)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith({
      event: 'travel-chat.cloudflare-fallback',
      stage: 'plan',
      reason: 'INVALID_TOKEN_FORMAT',
    });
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
