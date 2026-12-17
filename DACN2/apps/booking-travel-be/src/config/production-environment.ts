import { sePayConfiguration } from '../modules/payments/sepay';

const SIGNING_SECRETS = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'OTP_HASH_SECRET',
  'BOOKING_QUOTE_SECRET',
  'BOOKING_QR_SECRET',
] as const;

export function resolveApiPort(env: NodeJS.ProcessEnv): number {
  return Number(
    (env.NODE_ENV === 'production' ? env.PORT : env.API_PORT)?.trim() ||
      (env.NODE_ENV === 'production' ? env.API_PORT : env.PORT)?.trim() ||
      3000,
  );
}

export function configuredOrigins(value?: string): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function httpsUrl(value?: string) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ? url
    : null;
}

export function validateProductionEnvironment(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV !== 'production') return env;

  const invalid = new Set<string>();
  const port = resolveApiPort(env);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    invalid.add('PORT/API_PORT');
  }

  const databaseUrl = env.DATABASE_URL ?? '';
  if (!URL.canParse(databaseUrl)) {
    invalid.add('DATABASE_URL');
  } else {
    const url = new URL(databaseUrl);
    if (
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname ||
      !url.username ||
      url.pathname.length < 2
    ) {
      invalid.add('DATABASE_URL');
    }
  }

  const origins = configuredOrigins(env.CORS_ALLOWED_ORIGINS);
  if (
    !origins.length ||
    origins.some((origin) => {
      if (!URL.canParse(origin) || origin.includes('*')) return true;
      const url = new URL(origin);
      return url.protocol !== 'https:' || url.origin !== origin;
    })
  ) {
    invalid.add('CORS_ALLOWED_ORIGINS');
  }

  const secrets = new Set<string>();
  for (const key of SIGNING_SECRETS) {
    const value = env[key] ?? '';
    if (
      value.length < 32 ||
      new Set(value).size < 8 ||
      /\s|change[-_ ]?(?:me|this)|replace[-_ ]?me|placeholder|example/i.test(
        value,
      ) ||
      /(?:^|[-_])(?:dev(?:elopment)?|demo|test|local|default|replace)(?:[-_]|$)/i.test(
        value,
      ) ||
      secrets.has(value)
    ) {
      invalid.add(key);
    }
    secrets.add(value);
  }

  for (const key of [
    'BOOKING_AI_DEMO',
    'SKIP_DATABASE_CONNECT',
    'AUTH_EXPOSE_DEVELOPMENT_OTP',
    'PAYMENT_SIMULATOR_ENABLED',
  ]) {
    if (/^(?:1|true)$/i.test(env[key]?.trim() ?? '')) invalid.add(key);
  }

  if (env.RENDER_PROXY_TRUST === 'true' && env.RENDER !== 'true')
    invalid.add('RENDER_PROXY_TRUST');

  if (
    env.PAYMENT_SEPAY_ENABLED === 'true' &&
    (!sePayConfiguration(env) || secrets.has(env.SEPAY_WEBHOOK_SECRET ?? ''))
  )
    invalid.add('PAYMENT_SEPAY_ENABLED/SEPAY_*');

  if (
    env.OTP_EMAIL_PROVIDER &&
    !['disabled', 'resend'].includes(env.OTP_EMAIL_PROVIDER)
  )
    invalid.add('OTP_EMAIL_PROVIDER');
  if (env.OTP_EMAIL_PROVIDER === 'resend') {
    if (!env.OTP_EMAIL_API_KEY?.trim()) invalid.add('OTP_EMAIL_API_KEY');
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.OTP_EMAIL_FROM ?? ''))
      invalid.add('OTP_EMAIL_FROM');
    const recipients = (env.OTP_EMAIL_PILOT_RECIPIENTS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (
      (env.OTP_EMAIL_FROM?.endsWith('@resend.dev') && !recipients.length) ||
      recipients.some((address) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    )
      invalid.add('OTP_EMAIL_PILOT_RECIPIENTS');
  }

  if (env.S3_REGION || env.R2_ENDPOINT) {
    const endpoint = httpsUrl(env.R2_ENDPOINT);
    const publicBase = httpsUrl(env.R2_PUBLIC_BASE_URL);
    if (!endpoint) invalid.add('R2_ENDPOINT');
    if (!publicBase) invalid.add('R2_PUBLIC_BASE_URL');
    for (const key of [
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_PUBLIC_BUCKET',
      'R2_BUCKET',
      'R2_CHAT_BUCKET',
    ]) {
      if (!env[key]?.trim()) invalid.add(key);
    }
    if (
      new Set([env.R2_PUBLIC_BUCKET, env.R2_BUCKET, env.R2_CHAT_BUCKET])
        .size !== 3
    )
      invalid.add('R2_PUBLIC_BUCKET/R2_BUCKET/R2_CHAT_BUCKET');
    if (
      endpoint?.pathname === '/storage/v1/s3' ||
      endpoint?.pathname === '/storage/v1/s3/'
    ) {
      if (!env.S3_REGION?.trim() || env.S3_REGION === 'auto')
        invalid.add('S3_REGION');
      if (
        publicBase?.pathname.replace(/\/$/, '') !==
        `/storage/v1/object/public/${env.R2_PUBLIC_BUCKET}`
      )
        invalid.add('R2_PUBLIC_BASE_URL');
    }
  }

  if (
    env.AI_TRAVEL_CHAT_PROVIDER &&
    !['disabled', 'gemini', 'cloudflare'].includes(env.AI_TRAVEL_CHAT_PROVIDER)
  )
    invalid.add('AI_TRAVEL_CHAT_PROVIDER');
  if (env.AI_TRAVEL_CHAT_PROVIDER === 'cloudflare') {
    if (
      !/^[a-f0-9]{32}$/i.test(
        env.AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID?.trim() ?? '',
      )
    )
      invalid.add('AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID');
    if (!env.AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN?.trim())
      invalid.add('AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN');
  }
  if (env.AI_TRAVEL_CHAT_PROVIDER === 'gemini') {
    if (!env.AI_TRAVEL_CHAT_GEMINI_API_KEY?.trim())
      invalid.add('AI_TRAVEL_CHAT_GEMINI_API_KEY');
    if (env.AI_TRAVEL_CHAT_GEMINI_PUBLIC_ADVICE !== 'true') {
      if (
        !env.AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS?.split(',').some((id) =>
          id.trim(),
        )
      )
        invalid.add('AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS');
      if (env.AI_TRAVEL_CHAT_GEMINI_PUBLIC_PILOT !== 'true')
        invalid.add('AI_TRAVEL_CHAT_GEMINI_PUBLIC_PILOT');
    }
    for (const key of [
      'AI_TRAVEL_CHAT_GEMINI_RPM',
      'AI_TRAVEL_CHAT_GEMINI_RPD',
    ]) {
      if (env[key] && (!/^\d+$/.test(env[key]) || Number(env[key]) < 1))
        invalid.add(key);
    }
  }

  if (
    env.AI_EMBEDDING_ENABLED === 'true' &&
    env.AI_EMBEDDING_PROVIDER === 'gemini'
  ) {
    if (!env.AI_EMBEDDING_API_KEY?.trim()) invalid.add('AI_EMBEDDING_API_KEY');
    if (env.AI_EMBEDDING_MODEL !== 'gemini-embedding-2')
      invalid.add('AI_EMBEDDING_MODEL');
    if (env.AI_EMBEDDING_GEMINI_PUBLIC_PILOT !== 'true')
      invalid.add('AI_EMBEDDING_GEMINI_PUBLIC_PILOT');
    if (!env.AI_EMBEDDING_GEMINI_APPROVED_VERSIONS?.trim())
      invalid.add('AI_EMBEDDING_GEMINI_APPROVED_VERSIONS');
    if (
      !env.REDIS_URL ||
      !URL.canParse(env.REDIS_URL) ||
      !['redis:', 'rediss:'].includes(new URL(env.REDIS_URL).protocol) ||
      ['localhost', '127.0.0.1', '[::1]'].includes(
        new URL(env.REDIS_URL).hostname,
      )
    )
      invalid.add('REDIS_URL');
  }

  if (invalid.size) {
    throw new Error(
      `Invalid production configuration: ${[...invalid].join(', ')}`,
    );
  }
  return env;
}
