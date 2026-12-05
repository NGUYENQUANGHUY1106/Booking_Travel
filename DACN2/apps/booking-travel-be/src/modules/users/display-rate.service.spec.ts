import { DisplayRateService } from './display-rate.service';

describe('DisplayRateService', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-05T08:00:00Z'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('reuses a fresh rate during provider downtime and discards it after expiration', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          base: 'USD',
          quote: 'VND',
          date: '2026-12-04',
          rate: 26000,
        }),
      )
      .mockRejectedValue(new Error('timeout'));
    const service = new DisplayRateService();
    const results = await Promise.all([service.get(), service.get()]);
    expect(results).toEqual([
      expect.objectContaining({ vndPerUsd: 26000, source: 'Frankfurter' }),
      expect.objectContaining({ vndPerUsd: 26000, source: 'Frankfurter' }),
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    jest.setSystemTime(new Date('2026-12-06'));
    await expect(service.get()).resolves.toMatchObject({ vndPerUsd: 26000 });
    jest.setSystemTime(new Date('2026-12-08'));
    await expect(service.get()).resolves.toBeNull();
  });

  it('rejects a stale quote and an unexpected currency pair', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          base: 'USD',
          quote: 'VND',
          date: '2026-11-20',
          rate: 26000,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          base: 'USD',
          quote: 'JPY',
          date: '2026-12-05',
          rate: 150,
        }),
      );
    const service = new DisplayRateService();
    await expect(service.get()).resolves.toBeNull();
    jest.setSystemTime(new Date('2026-12-05T09:00:00Z'));
    await expect(service.get()).resolves.toBeNull();
  });
});
