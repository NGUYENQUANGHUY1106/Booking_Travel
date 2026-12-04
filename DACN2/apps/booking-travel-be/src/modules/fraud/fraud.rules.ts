import { createHash } from 'node:crypto';
import { FraudSeverity, FraudTargetType, Prisma } from '@prisma/client';

export const FRAUD_RULES = {
  BOOKING_EXIT_BURST: {
    version: '1',
    minimum: 4,
    windowMs: 24 * 60 * 60 * 1000,
    baseScore: 55,
    extraScore: 8,
  },
  PAYMENT_AMOUNT_MISMATCH: {
    version: '1',
    baseScore: 80,
  },
  PAYMENT_RECONCILIATION: {
    version: '1',
    baseScore: 65,
  },
  REVIEW_COPY_BURST: {
    version: '1',
    minimum: 3,
    distinctHotels: 2,
    windowMs: 7 * 24 * 60 * 60 * 1000,
    baseScore: 60,
    extraScore: 5,
  },
} as const;

export type DetectorId = keyof typeof FRAUD_RULES;

export type FraudSignal = {
  detectorId: DetectorId;
  dedupBucket: Date;
  windowStart: Date;
  windowEnd: Date;
  targetType: FraudTargetType;
  targetId: string;
  hotelId?: string;
  bookingId?: string;
  paymentId?: string;
  score: number;
  reasonCodes: string[];
  evidenceRefs: Prisma.InputJsonValue;
  featureSummary: Prisma.InputJsonValue;
};

export function riskSeverity(score: number): FraudSeverity {
  return score >= 75
    ? FraudSeverity.HIGH
    : score >= 50
      ? FraudSeverity.MEDIUM
      : FraudSeverity.LOW;
}

export function utcDay(date: Date): Date {
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function dedupKey(signal: FraudSignal): string {
  return createHash('sha256')
    .update(
      [
        signal.targetType,
        signal.targetId,
        signal.detectorId,
        FRAUD_RULES[signal.detectorId].version,
        signal.dedupBucket.toISOString(),
      ].join('|'),
    )
    .digest('hex');
}

export function normalizedReview(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN');
}
