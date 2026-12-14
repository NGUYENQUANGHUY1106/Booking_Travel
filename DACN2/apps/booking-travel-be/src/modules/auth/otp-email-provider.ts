import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { VerificationChannel, VerificationPurpose } from '@prisma/client';

@Injectable()
export class OtpEmailProvider {
  private readonly logger = new Logger(OtpEmailProvider.name);
  private retryAfter = 0;
  private windowStarted = 0;
  private sends = 0;

  get enabled() {
    return process.env.OTP_EMAIL_PROVIDER === 'resend';
  }

  allows(channel: VerificationChannel, target?: string) {
    if (!this.enabled) return process.env.NODE_ENV !== 'production';
    if (
      channel !== VerificationChannel.EMAIL ||
      !process.env.OTP_EMAIL_API_KEY?.trim() ||
      !process.env.OTP_EMAIL_FROM?.trim() ||
      this.retryAfter > Date.now()
    )
      return false;
    const recipients = (process.env.OTP_EMAIL_PILOT_RECIPIENTS ?? '')
      .toLowerCase()
      .split(',')
      .map((address) => address.trim())
      .filter(Boolean);
    return (
      target === undefined ||
      recipients.length === 0 ||
      recipients.includes(target)
    );
  }

  requireAvailable(channel: VerificationChannel, target?: string) {
    if (!this.allows(channel, target)) {
      throw new ServiceUnavailableException({
        code: 'AUTH_OTP_DELIVERY_UNAVAILABLE',
        message: 'Chưa thể gửi mã xác minh qua kênh này. Vui lòng thử lại sau.',
      });
    }
  }

  async send(
    target: string,
    otp: string,
    sessionId: string,
    purpose: VerificationPurpose,
  ) {
    const now = Date.now();
    if (now - this.windowStarted >= 60_000) {
      this.windowStarted = now;
      this.sends = 0;
    }
    if (!this.allows(VerificationChannel.EMAIL, target) || this.sends >= 12)
      return false;
    this.sends++;
    const reset = purpose === VerificationPurpose.PASSWORD_RESET;
    let reason = 'NETWORK';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + process.env.OTP_EMAIL_API_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'booking-travel-otp/' + sessionId,
        },
        signal: AbortSignal.timeout(6_000),
        body: JSON.stringify({
          from: process.env.OTP_EMAIL_FROM,
          to: [target],
          subject: reset
            ? 'Đặt lại mật khẩu Booking Travel'
            : 'Xác minh tài khoản Booking Travel',
          text: `Mã xác minh Booking Travel của bạn là ${otp}. Không chia sẻ mã này. Nếu bạn không yêu cầu mã, hãy bỏ qua email.`,
        }),
      });
      reason = 'HTTP_' + response.status;
      if (response.ok) {
        reason = 'INVALID_RESPONSE';
        const body = (await response.json()) as { id?: unknown };
        if (typeof body.id === 'string' && body.id.length) return true;
      } else if (
        response.status === 429 ||
        response.status === 401 ||
        response.status === 403
      ) {
        this.retryAfter = Date.now() + 60_000;
      }
    } catch {
      // A timeout can occur after delivery. Preserve the existing challenge for retry.
    }
    this.logger.warn({ event: 'otp.email.delivery_unconfirmed', reason });
    return false;
  }
}
