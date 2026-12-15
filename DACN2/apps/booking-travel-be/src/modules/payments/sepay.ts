import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { z } from 'zod';
import type { SimulatorEvent } from './simulator-signature';

export type SePayProvider = 'SEPAY_TEST' | 'SEPAY';
export type SePayEvent = SimulatorEvent & {
  occurredAt: Date;
  timestampPrecisionMs: 1_000 | 60_000;
};

export function sePayConfiguration(env: NodeJS.ProcessEnv = process.env) {
  if (env.PAYMENT_SEPAY_ENABLED !== 'true') return null;
  const environment = env.SEPAY_ENVIRONMENT;
  const bank = env.SEPAY_BANK_CODE?.trim() ?? '';
  const account = env.SEPAY_ACCOUNT_NUMBER?.trim() ?? '';
  const holder = env.SEPAY_ACCOUNT_NAME?.trim() ?? '';
  const prefix = env.SEPAY_PAYMENT_PREFIX?.trim() ?? '';
  const secret = env.SEPAY_WEBHOOK_SECRET ?? '';
  const testUsers = new Set(
    env.SEPAY_TEST_USER_IDS?.split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const testHotel = env.SEPAY_TEST_HOTEL_ID?.trim();
  if (
    (environment !== 'test' && environment !== 'live') ||
    (environment === 'live' && env.PAYMENT_SEPAY_LIVE_ENABLED !== 'true') ||
    (environment === 'test' && (!testHotel || !testUsers.size)) ||
    !/^[a-z0-9]{2,40}$/i.test(bank) ||
    !/^\d{6,24}$/.test(account) ||
    !holder ||
    holder.length > 100 ||
    !/^[A-Z]{2,5}$/.test(prefix) ||
    secret.length < 32 ||
    secret.trim() !== secret ||
    /^(?:example|change.?me|replace|default)/i.test(secret) ||
    new Set(secret).size < 8
  )
    return null;
  const provider: SePayProvider =
    environment === 'test' ? 'SEPAY_TEST' : 'SEPAY';
  return {
    environment,
    provider,
    bank,
    account,
    holder,
    prefix,
    secret,
    testUsers,
    testHotel,
    merchantId: createHash('sha256')
      .update(`${provider}:${bank.toUpperCase()}:${account}`)
      .digest('hex'),
  };
}

export function sePayAvailable(
  userId: string | undefined,
  hotelId: string | undefined,
  config = sePayConfiguration(),
) {
  return Boolean(
    config &&
    userId &&
    (config.environment === 'live' ||
      (config.testUsers.has(userId) && config.testHotel === hotelId)),
  );
}

export function sePayReference(prefix: string) {
  return prefix + randomBytes(6).toString('hex').toUpperCase();
}

export function sePayInstructions(
  config: NonNullable<ReturnType<typeof sePayConfiguration>>,
  reference: string,
  amount: string,
) {
  const qr = new URL('https://vietqr.app/img');
  qr.search = new URLSearchParams({
    acc: config.account,
    bank: config.bank,
    amount,
    des: reference,
    template: 'qronly',
  }).toString();
  return {
    environment: config.environment,
    bank: config.bank,
    accountNumber: config.account,
    accountName: config.holder,
    content: reference,
    qrUrl: config.environment === 'live' ? qr.toString() : null,
    testQrContent:
      config.environment === 'test'
        ? `BOOKING TRAVEL SEPAY TEST\n${reference}\n${amount} VND`
        : null,
  };
}

const payload = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  gateway: z.string().min(1).max(60),
  accountNumber: z.string().min(1).max(32),
  subAccount: z.string().max(80).optional().nullable(),
  transferType: z.enum(['in', 'out']),
  transferAmount: z.number().int().positive().max(999_999_999_999),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  code: z.string().max(80).nullable(),
  content: z.string().max(4096),
});

export function verifySePayWebhook(
  raw: Buffer | undefined,
  timestamp: string | undefined,
  signature: string | undefined,
  config: NonNullable<ReturnType<typeof sePayConfiguration>>,
  now = Date.now(),
) {
  if (!raw?.length || raw.length > 16_384)
    throw new BadRequestException('Payload SePay không hợp lệ.');
  if (
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300 ||
    !signature ||
    !/^sha256=[\da-f]{64}$/i.test(signature)
  ) {
    throw new UnauthorizedException(
      'Chữ ký hoặc thời gian SePay không hợp lệ.',
    );
  }
  const expected = createHmac('sha256', config.secret)
    .update(`${timestamp}.`)
    .update(raw)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex')))
    throw new UnauthorizedException('Chữ ký SePay không hợp lệ.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new BadRequestException('JSON SePay không hợp lệ.');
  }
  const checked = payload.safeParse(parsed);
  if (!checked.success)
    throw new BadRequestException('Payload SePay không hợp lệ.');
  const data = checked.data;
  if (
    data.accountNumber !== config.account ||
    data.gateway.toUpperCase() !== config.bank.toUpperCase() ||
    data.subAccount
  )
    throw new UnauthorizedException('Tài khoản nhận SePay không hợp lệ.');
  const occurredAt = new Date(
    `${data.transactionDate.replace(' ', 'T')}+07:00`,
  );
  if (
    Number.isNaN(occurredAt.getTime()) ||
    occurredAt.getTime() > now + 300_000
  )
    throw new BadRequestException('Thời gian giao dịch SePay không hợp lệ.');
  if (data.transferType === 'out') return null;

  const code = data.code?.toUpperCase() ?? '';
  const pattern = new RegExp(`^${config.prefix}[0-9A-F]{12}$`);
  const merchantReference =
    pattern.test(code) &&
    data.content
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .includes(code)
      ? code
      : '';
  // Live MBBank records can report the start of the minute instead of the transfer second.
  const timestampPrecisionMs =
    config.provider === 'SEPAY' &&
    data.gateway.toUpperCase() === 'MBBANK' &&
    occurredAt.getUTCSeconds() === 0
      ? 60_000
      : 1_000;
  const event: SePayEvent = {
    eventId: String(data.id),
    providerTxnId: `${config.provider}:${data.id}`,
    merchantReference,
    merchantId: config.merchantId,
    amount: String(data.transferAmount),
    currency: 'VND',
    status: 'SUCCESS',
    occurredAt,
    timestampPrecisionMs,
  };
  return { event, payloadHash: createHash('sha256').update(raw).digest('hex') };
}
