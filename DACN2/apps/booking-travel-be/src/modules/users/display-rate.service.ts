import { Injectable } from '@nestjs/common';

const CHECK_INTERVAL_MS = 30 * 60_000;
const MAX_QUOTE_AGE_MS = 4 * 86_400_000;

type DisplayRate = {
  vndPerUsd: number;
  date: string;
  source: 'Frankfurter';
  expiresAt: string;
};

@Injectable()
export class DisplayRateService {
  private cached: DisplayRate | null = null;
  private checkedAt: number | null = null;
  private pending: Promise<DisplayRate | null> | null = null;

  async get() {
    if (this.pending) return this.pending;
    if (
      this.checkedAt !== null &&
      Date.now() - this.checkedAt < CHECK_INTERVAL_MS
    )
      return this.validRate();
    this.pending = this.refresh();

    try {
      return await this.pending;
    } finally {
      this.pending = null;
    }
  }

  private validRate() {
    return this.cached && Date.parse(this.cached.expiresAt) > Date.now()
      ? this.cached
      : null;
  }

  private async refresh() {
    try {
      const response = await fetch(
        'https://api.frankfurter.dev/v2/rate/USD/VND',
        { signal: AbortSignal.timeout(4000) },
      );
      if (!response.ok) return this.validRate();
      const quote = (await response.json()) as {
        date?: unknown;
        rate?: unknown;
        base?: unknown;
        quote?: unknown;
      };
      if (
        quote.base !== 'USD' ||
        quote.quote !== 'VND' ||
        typeof quote.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(quote.date) ||
        typeof quote.rate !== 'number' ||
        !Number.isFinite(quote.rate) ||
        quote.rate <= 0
      )
        return this.validRate();

      const quotedAt = Date.parse(quote.date);
      const now = Date.now();
      if (
        !Number.isFinite(quotedAt) ||
        quotedAt > now + 86_400_000 ||
        quotedAt + MAX_QUOTE_AGE_MS <= now
      )
        return this.validRate();

      if (!this.cached || quote.date >= this.cached.date) {
        this.cached = {
          date: quote.date,
          vndPerUsd: quote.rate,
          source: 'Frankfurter',
          expiresAt: new Date(quotedAt + MAX_QUOTE_AGE_MS).toISOString(),
        };
      }
      return this.validRate();
    } catch {
      return this.validRate();
    } finally {
      this.checkedAt = Date.now();
    }
  }
}
