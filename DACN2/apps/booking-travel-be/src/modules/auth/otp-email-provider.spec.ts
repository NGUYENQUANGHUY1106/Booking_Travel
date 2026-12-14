import { VerificationChannel, VerificationPurpose } from '@prisma/client';
import { OtpEmailProvider } from './otp-email-provider';

describe('Production OTP email contract', () => {
  const env = process.env;
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  beforeEach(() => {
    process.env = {
      ...env,
      NODE_ENV: 'production',
      OTP_EMAIL_PROVIDER: 'resend',
      OTP_EMAIL_API_KEY: 'fixture',
      OTP_EMAIL_FROM: 'pilot@example.invalid',
      OTP_EMAIL_PILOT_RECIPIENTS: 'qa@example.invalid',
    };
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('blocks delivery before any call with no provider, outside pilot, and for SMS', () => {
    const provider = new OtpEmailProvider();
    expect(() => provider.requireAvailable(VerificationChannel.SMS)).toThrow();
    expect(() =>
      provider.requireAvailable(
        VerificationChannel.EMAIL,
        'outside@example.invalid',
      ),
    ).toThrow();
    delete process.env.OTP_EMAIL_PROVIDER;
    expect(() =>
      provider.requireAvailable(VerificationChannel.EMAIL),
    ).toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the fixed HTTPS endpoint and challenge idempotency key', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 'mock-email-id' }));
    const provider = new OtpEmailProvider();
    await expect(
      provider.send(
        'qa@example.invalid',
        '123457',
        'challenge1',
        VerificationPurpose.REGISTRATION,
      ),
    ).resolves.toBe(true);
    const [[url, options]] = fetchMock.mock.calls;
    expect(url).toBe('https://api.resend.com/emails');
    expect(options?.redirect).toBe('error');
    expect(new Headers(options?.headers).get('Idempotency-Key')).toBe(
      'booking-travel-otp/challenge1',
    );
    expect(typeof options?.body).toBe('string');
    const body = JSON.parse(options?.body as string) as {
      from: string;
      to: string[];
      text: string;
    };
    expect(body).toMatchObject({
      from: 'pilot@example.invalid',
      to: ['qa@example.invalid'],
    });
    expect(body.text).toContain('123457');
  });

  it('backs off after provider quota and does not claim that mail was sent', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 429 }));
    const provider = new OtpEmailProvider();
    const send = () =>
      provider.send(
        'qa@example.invalid',
        '123457',
        'challenge2',
        VerificationPurpose.PASSWORD_RESET,
      );
    await expect(send()).resolves.toBe(false);
    await expect(send()).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats timeout as unconfirmed delivery', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    await expect(
      new OtpEmailProvider().send(
        'qa@example.invalid',
        '123457',
        'challenge3',
        VerificationPurpose.REGISTRATION,
      ),
    ).resolves.toBe(false);
  });
});
