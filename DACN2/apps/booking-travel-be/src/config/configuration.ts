import { resolveApiPort } from './production-environment';

export default () => ({
  app: {
    environment: process.env.NODE_ENV ?? 'development',
    port: resolveApiPort(process.env),
    prefix: process.env.API_PREFIX ?? 'api',
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },
  storage: {
    region: process.env.S3_REGION,
    chatBucket: process.env.R2_CHAT_BUCKET?.trim(),
    endpoint: process.env.R2_ENDPOINT,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET,
    publicBucket: process.env.R2_PUBLIC_BUCKET,
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL,
  },
  auth: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
    refreshTtlSeconds: Number(process.env.JWT_REFRESH_TTL_SECONDS ?? 2_592_000),
    otpHashSecret: process.env.OTP_HASH_SECRET ?? process.env.JWT_ACCESS_SECRET,
    otpTtlSeconds: Number(process.env.OTP_TTL_SECONDS ?? 600),
    otpResendCooldownSeconds: Number(
      process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 60,
    ),
    otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS ?? 5),
    otpMaxSends: Number(process.env.OTP_MAX_SENDS ?? 5),
    allowUnverifiedRegistration:
      process.env.NODE_ENV === 'production' &&
      process.env.AUTH_ALLOW_UNVERIFIED_REGISTRATION === 'true',
    exposeDevelopmentOtp:
      process.env.NODE_ENV !== 'production' &&
      process.env.AUTH_EXPOSE_DEVELOPMENT_OTP === 'true',
  },
  travelPlanner: {
    enabled: process.env.GEMINI_TRAVEL_PLANNER_ENABLED === 'true',
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    model:
      process.env.GEMINI_TRAVEL_PLANNER_MODEL ||
      process.env.GEMINI_REVIEW_MODEL ||
      'gemini-3.1-flash-lite',
  },
  hotelComparison: {
    enabled: process.env.GEMINI_COMPARISON_ENABLED === 'true',
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    model: process.env.GEMINI_COMPARISON_MODEL || 'gemini-3.1-flash-lite',
  },
  reviewSummary: {
    enabled: process.env.GEMINI_REVIEW_ENABLED === 'true',
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    model: process.env.GEMINI_REVIEW_MODEL || 'gemini-3.1-flash-lite',
    timeoutMs: 10_000,
  },
  ai: {
    provider: process.env.AI_PROVIDER ?? 'openai-compatible',
    baseUrl:
      process.env.AI_BASE_URL ||
      (process.env.AI_PROVIDER === 'gemini-openai'
        ? 'https://generativelanguage.googleapis.com/v1beta/openai'
        : undefined),
    apiKey:
      process.env.AI_API_KEY ||
      (process.env.AI_PROVIDER === 'gemini-openai'
        ? process.env.GEMINI_API_KEY?.trim()
        : undefined),
    model:
      process.env.AI_MODEL ||
      (process.env.AI_PROVIDER === 'gemini-openai'
        ? process.env.GEMINI_REVIEW_MODEL || 'gemini-3.1-flash-lite'
        : undefined),
    timeoutMs: Number(
      process.env.AI_TIMEOUT_MS ??
        (process.env.AI_PROVIDER === 'gemini-openai' ? 30_000 : 15_000),
    ),
    maxContextMessages: Number(process.env.AI_MAX_CONTEXT_MESSAGES ?? 12),
  },
});
