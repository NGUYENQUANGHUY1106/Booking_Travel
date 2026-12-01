import { ConfigService } from '@nestjs/config';
import { AssistantProvider } from './assistant-provider';

describe('AssistantProvider', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('reports that no LLM is configured when server credentials are absent', () => {
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const provider = new AssistantProvider(config as unknown as ConfigService);

    expect(provider.configured()).toBe(false);
  });

  it('checks that a local Ollama model is downloaded before enabling support', async () => {
    const values: Record<string, string> = {
      'ai.provider': 'ollama',
      'ai.baseUrl': 'http://127.0.0.1:11434/v1',
      'ai.apiKey': 'ollama',
      'ai.model': 'qwen2.5:1.5b',
    };
    const config = { get: jest.fn((key: string) => values[key]) };
    const provider = new AssistantProvider(config as unknown as ConfigService);
    const fetchMock = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockResolvedValue(
        new Response(JSON.stringify({ models: [{ name: 'qwen2.5:1.5b' }] }), {
          status: 200,
        }),
      );
    global.fetch = fetchMock;

    await expect(provider.ready()).resolves.toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(
      new URL('http://127.0.0.1:11434/api/tags'),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ models: [] }), { status: 200 }),
    );
    await expect(provider.ready()).resolves.toBe(false);
  });

  it('checks that a configured Gemini model is available', async () => {
    const values: Record<string, string> = {
      'ai.provider': 'gemini-openai',
      'ai.baseUrl': 'https://generativelanguage.googleapis.com/v1beta/openai',
      'ai.apiKey': 'server-gemini-key',
      'ai.model': 'gemini-3.1-flash-lite',
    };
    const config = { get: jest.fn((key: string) => values[key]) };
    const fetchMock = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockResolvedValue(new Response('{}', { status: 200 }));
    global.fetch = fetchMock;

    const provider = new AssistantProvider(config as unknown as ConfigService);
    await expect(provider.ready()).resolves.toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite',
    );
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      'x-goog-api-key': 'server-gemini-key',
    });

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));
    await expect(provider.ready()).resolves.toBe(false);
  });

  it('calls an OpenAI-compatible endpoint without exposing the key in output', async () => {
    const values: Record<string, string | number> = {
      'ai.baseUrl': 'https://provider.example/v1/',
      'ai.apiKey': 'server-secret',
      'ai.model': 'test-model',
      'ai.provider': 'compatible-test',
      'ai.timeoutMs': 1000,
    };
    const config = { get: jest.fn((key: string) => values[key]) };
    const fetchMock = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '  Kết quả có căn cứ.  ' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    global.fetch = fetchMock;
    const provider = new AssistantProvider(config as unknown as ConfigService);

    const result = await provider.complete({
      message: 'Tìm khách sạn',
      draftAnswer: 'Có một kết quả.',
      history: [],
      groundedFacts: ['hotelId=hotel-1; tên=Khách sạn thật'],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://provider.example/v1/chat/completions',
    );
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      Authorization: 'Bearer server-secret',
      'Content-Type': 'application/json',
    });
    expect(result).toEqual({
      answer: 'Kết quả có căn cứ.',
      provider: 'compatible-test',
      model: 'test-model',
    });
  });
});
