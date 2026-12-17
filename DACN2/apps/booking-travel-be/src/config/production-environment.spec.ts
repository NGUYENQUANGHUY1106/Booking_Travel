import { randomBytes } from 'node:crypto';
import { browserOriginPolicy } from './browser-origin';
import {
  resolveApiPort,
  validateProductionEnvironment,
} from './production-environment';

function productionEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    PORT: '10000',
    API_PORT: '3001',
    DATABASE_URL: 'postgresql://runtime@database.example.invalid/booking',
    CORS_ALLOWED_ORIGINS: 'https://booking.example.invalid',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    OTP_HASH_SECRET: randomBytes(32).toString('hex'),
    BOOKING_QUOTE_SECRET: randomBytes(32).toString('hex'),
    BOOKING_QR_SECRET: randomBytes(32).toString('hex'),
  };
}

describe('Production runtime configuration', () => {
  it('requires a backend key and explicit public advice or a restricted Gemini pilot', () => {
    const env = {
      ...productionEnv(),
      AI_TRAVEL_CHAT_PROVIDER: 'gemini',
      AI_TRAVEL_CHAT_GEMINI_PUBLIC_ADVICE: 'true',
    };
    expect(() => validateProductionEnvironment(env)).toThrow(
      /AI_TRAVEL_CHAT_GEMINI_API_KEY/,
    );
    const configured = { ...env, AI_TRAVEL_CHAT_GEMINI_API_KEY: 'fixture' };
    expect(validateProductionEnvironment(configured)).toBe(configured);
    const restricted = {
      ...configured,
      AI_TRAVEL_CHAT_GEMINI_PUBLIC_ADVICE: 'false',
    };
    expect(() => validateProductionEnvironment(restricted)).toThrow(
      /AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS/,
    );
    const pilot = {
      ...restricted,
      AI_TRAVEL_CHAT_GEMINI_PUBLIC_PILOT: 'true',
      AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS: 'pilot',
    };
    expect(validateProductionEnvironment(pilot)).toBe(pilot);
  });

  it('prefers Render PORT in production and keeps API_PORT for local use', () => {
    const env = productionEnv();
    expect(validateProductionEnvironment(env)).toBe(env);
    expect(resolveApiPort(env)).toBe(10_000);
    expect(resolveApiPort({ ...env, NODE_ENV: 'development' })).toBe(3_001);
    expect(resolveApiPort({ ...env, PORT: undefined })).toBe(3_001);
    expect(resolveApiPort({ PORT: '6000' })).toBe(6_000);
    expect(resolveApiPort({})).toBe(3_000);
  });

  it.each([
    ['PORT', '70000'],
    ['DATABASE_URL', 'https://not-a-postgresql-database.example.invalid/'],
    ['DATABASE_URL', undefined],
    ['CORS_ALLOWED_ORIGINS', 'https://*.example.invalid'],
    ['CORS_ALLOWED_ORIGINS', 'https://booking.example.invalid/path'],
    ['CORS_ALLOWED_ORIGINS', undefined],
    ['JWT_ACCESS_SECRET', 'replace-me-with-a-long-secret-before-use'],
    ['JWT_ACCESS_SECRET', 'local-development-access-replace-in-production'],
    ['BOOKING_QUOTE_SECRET', 'booking-quote-secret-replace-before-deployment'],
    ['JWT_REFRESH_SECRET', undefined],
    ['BOOKING_AI_DEMO', '1'],
    ['SKIP_DATABASE_CONNECT', 'true'],
    ['AUTH_EXPOSE_DEVELOPMENT_OTP', 'true'],
    ['PAYMENT_SIMULATOR_ENABLED', 'true'],
    ['RENDER_PROXY_TRUST', 'true'],
    ['AI_TRAVEL_CHAT_PROVIDER', 'ollama'],
    ['OTP_EMAIL_PROVIDER', 'insecure-provider'],
  ])('rejects an invalid %s setting without echoing values', (key, value) => {
    expect(() =>
      validateProductionEnvironment({ ...productionEnv(), [key]: value }),
    ).toThrow(new RegExp(`^Invalid production configuration: ${key}`));
  });

  it('enables Cloudflare for public chat only with a valid backend account and token', () => {
    const env = { ...productionEnv(), AI_TRAVEL_CHAT_PROVIDER: 'cloudflare' };
    expect(() => validateProductionEnvironment(env)).toThrow(
      /AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID/,
    );
    const configured = {
      ...env,
      AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
      AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN: 'test-token',
    };
    expect(validateProductionEnvironment(configured)).toBe(configured);
  });

  it('rejects signing secret reuse', () => {
    const env = productionEnv();
    env.JWT_REFRESH_SECRET = env.JWT_ACCESS_SECRET;
    expect(() => validateProductionEnvironment(env)).toThrow(
      /^Invalid production configuration: JWT_REFRESH_SECRET$/,
    );
  });

  it('uses exact browser origins and still accepts native requests without an Origin', () => {
    const { allowsOrigin } = browserOriginPolicy(productionEnv());
    expect(allowsOrigin('https://booking.example.invalid')).toBe(true);
    expect(allowsOrigin('https://booking.example.invalid.evil.invalid')).toBe(
      false,
    );
    expect(allowsOrigin('null')).toBe(false);
    expect(allowsOrigin(undefined)).toBe(true);
    expect(
      browserOriginPolicy({ NODE_ENV: 'production' }).allowsOrigin(
        'https://other.example.invalid',
      ),
    ).toBe(false);
    expect(browserOriginPolicy({}).allowsOrigin('http://localhost:8081')).toBe(
      true,
    );
  });
});
