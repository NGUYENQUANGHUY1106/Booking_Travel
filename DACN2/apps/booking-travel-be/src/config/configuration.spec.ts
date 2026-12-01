import configuration from './configuration';

describe('AI provider configuration', () => {
  it('reuses the existing server-side Gemini key and model when explicitly selected', () => {
    const names = [
      'AI_PROVIDER',
      'AI_BASE_URL',
      'AI_API_KEY',
      'AI_MODEL',
      'AI_TIMEOUT_MS',
      'GEMINI_API_KEY',
      'GEMINI_REVIEW_MODEL',
    ] as const;
    const previous = Object.fromEntries(
      names.map((name) => [name, process.env[name]]),
    );
    try {
      process.env.AI_PROVIDER = 'gemini-openai';
      delete process.env.AI_BASE_URL;
      delete process.env.AI_API_KEY;
      delete process.env.AI_MODEL;
      delete process.env.AI_TIMEOUT_MS;
      process.env.GEMINI_API_KEY = 'test-gemini-key';
      process.env.GEMINI_REVIEW_MODEL = 'gemini-3.1-flash-lite';

      expect(configuration().ai).toMatchObject({
        provider: 'gemini-openai',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        apiKey: 'test-gemini-key',
        model: 'gemini-3.1-flash-lite',
        timeoutMs: 30_000,
      });
    } finally {
      for (const name of names) {
        const value = previous[name];
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});
