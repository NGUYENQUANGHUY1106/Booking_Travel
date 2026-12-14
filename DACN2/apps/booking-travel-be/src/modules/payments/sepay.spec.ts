import { createHmac } from 'node:crypto';
import {
  sePayAvailable,
  sePayConfiguration,
  sePayInstructions,
  sePayReference,
  verifySePayWebhook,
} from './sepay';

const env = {
  PAYMENT_SEPAY_ENABLED: 'true',
  SEPAY_ENVIRONMENT: 'test',
  SEPAY_BANK_CODE: 'MBBank',
  SEPAY_ACCOUNT_NUMBER: '1000000001',
  SEPAY_ACCOUNT_NAME: 'Local test account',
  SEPAY_PAYMENT_PREFIX: 'BTSBX',
  SEPAY_WEBHOOK_SECRET: 'sepay-unit-fixture-only-mR97f2Bc3y',
  SEPAY_TEST_USER_IDS: 'traveler-a',
  SEPAY_TEST_HOTEL_ID: 'test-hotel',
};

describe('SePay configuration and webhook verification', () => {
  const config = sePayConfiguration(env)!;
  const now = Date.UTC(2026, 11, 14, 10, 0, 0);
  const timestamp = String(now / 1000);
  const code = 'BTSBXABCDEF012345';
  const sample = {
    id: 123,
    transferAmount: 500000,
    transferType: 'in',
    transactionDate: '2026-12-14 17:00:00',
    gateway: 'MBBank',
    accountNumber: env.SEPAY_ACCOUNT_NUMBER,
    code,
    content: `${code} dat phong`,
  };
  const check = (body: object, stamp = timestamp) => {
    const raw = Buffer.from(JSON.stringify(body));
    const signature = createHmac('sha256', config.secret)
      .update(`${stamp}.`)
      .update(raw)
      .digest('hex');
    return verifySePayWebhook(raw, stamp, `sha256=${signature}`, config, now);
  };

  it('requires a pilot account and hotel in test mode and a separate live enable flag', () => {
    expect(sePayAvailable('traveler-a', 'test-hotel', config)).toBe(true);
    expect(sePayAvailable('traveler-b', 'test-hotel', config)).toBe(false);
    expect(sePayAvailable('traveler-a', 'other-hotel', config)).toBe(false);
    expect(
      sePayConfiguration({ ...env, SEPAY_ENVIRONMENT: 'live' }),
    ).toBeNull();
    expect(
      sePayConfiguration({
        ...env,
        SEPAY_WEBHOOK_SECRET: 'example'.repeat(10),
      }),
    ).toBeNull();
  });

  it('keeps test QR data separate from bank-transfer QR URLs', () => {
    const reference = sePayReference(config.prefix);
    expect(reference).toMatch(/^BTSBX[0-9A-F]{12}$/);
    const test = sePayInstructions(config, reference, '500000');
    expect(test.qrUrl).toBeNull();
    expect(test.testQrContent).toContain(reference);
    const live = sePayConfiguration({
      ...env,
      SEPAY_ENVIRONMENT: 'live',
      PAYMENT_SEPAY_LIVE_ENABLED: 'true',
    })!;
    const qr = new URL(sePayInstructions(live, reference, '500000').qrUrl!);
    expect(qr.origin).toBe('https://vietqr.app');
    expect(qr.searchParams.get('des')).toBe(reference);
    expect(qr.searchParams.get('amount')).toBe('500000');
    expect(live.merchantId).not.toBe(config.merchantId);
  });

  it('preserves the provider transaction id, exact VND amount, and Vietnamese event time', () => {
    expect(check(sample)?.event).toMatchObject({
      merchantReference: code,
      amount: '500000',
      currency: 'VND',
      providerTxnId: 'SEPAY_TEST:123',
      occurredAt: new Date(now),
    });
    expect(
      check({ ...sample, content: `X${code}Y` })?.event.merchantReference,
    ).toBe('');
    expect(check({ ...sample, code: null })?.event.merchantReference).toBe('');
    expect(check({ ...sample, transferType: 'out' })).toBeNull();
  });

  it('rejects stale signatures, other accounts, virtual accounts, and invalid amounts', () => {
    expect(() => check(sample, String(now / 1000 - 301))).toThrow();
    expect(() => check({ ...sample, accountNumber: '1000000002' })).toThrow();
    expect(() => check({ ...sample, subAccount: 'VA0000' })).toThrow();
    expect(() => check({ ...sample, transferAmount: 0.1 })).toThrow();
  });
});
