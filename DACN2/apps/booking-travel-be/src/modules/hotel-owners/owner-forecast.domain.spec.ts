import { forecastOccupancy } from './owner-forecast.domain';

describe('ST-AI-11 weekday baseline', () => {
  const history = Array.from({ length: 56 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 9, 1 + index))
      .toISOString()
      .slice(0, 10);
    return { date, capacity: 26, sold: 13 };
  });

  it('aggregates by sellable room nights and respects daily closures', () => {
    const result = forecastOccupancy(history, [
      {
        date: '2026-12-01',
        capacity: 26,
        bookedNights: 4,
        bookedValue: 400000,
        effectiveNightlyPrice: 100000,
      },
      {
        date: '2026-12-02',
        capacity: 20,
        bookedNights: 15,
        bookedValue: 1500000,
        effectiveNightlyPrice: 100000,
      },
    ]);
    expect(result.status).toBe('PRELIMINARY');
    expect(result.points[0]).toMatchObject({
      forecastNights: 13,
      occupancyPercent: 50,
      stayValue: 1300000,
    });
    expect(result.points[1]).toMatchObject({
      forecastNights: 15,
      occupancyPercent: 75,
      stayValue: 1500000,
    });
    const total = result.points.reduce(
      (sum, item) => sum + (item.forecastNights ?? 0),
      0,
    );
    expect((total / 46) * 100).toBeCloseTo(60.8696, 3);
    expect(
      result.points.every((item) => item.lower === null && item.upper === null),
    ).toBe(true);
  });

  it('never fabricates occupancy or revenue for cold start or zero capacity', () => {
    const result = forecastOccupancy(
      [],
      [
        {
          date: '2026-12-01',
          capacity: 0,
          bookedNights: 0,
          bookedValue: 0,
          effectiveNightlyPrice: 100000,
        },
        {
          date: '2026-12-02',
          capacity: 2,
          bookedNights: 1,
          bookedValue: 100000,
          effectiveNightlyPrice: 100000,
        },
      ],
    );
    expect(result.status).toBe('INSUFFICIENT_DATA');
    expect(result.points.map((item) => item.occupancyPercent)).toEqual([
      null,
      null,
    ]);
    expect(result.points.map((item) => item.stayValue)).toEqual([null, null]);
  });

  it('treats 56 open but unsold days as insufficient demand history', () => {
    const empty = history.map((item) => ({ ...item, sold: 0 }));
    const result = forecastOccupancy(empty, [
      {
        date: '2026-12-01',
        capacity: 2,
        bookedNights: 0,
        bookedValue: 0,
        effectiveNightlyPrice: 100000,
      },
    ]);
    expect(result.status).toBe('INSUFFICIENT_DATA');
    expect(result.points[0].occupancyPercent).toBeNull();
  });

  it('caps forecast at sellable capacity even if current bookings exceed it', () => {
    const result = forecastOccupancy(history, [
      {
        date: '2026-12-01',
        capacity: 2,
        bookedNights: 3,
        bookedValue: 300000,
        effectiveNightlyPrice: 100000,
      },
    ]);
    expect(result.points[0].forecastNights).toBe(2);
    expect(result.points[0].occupancyPercent).toBe(100);
  });

  it('discounts confirmed bookings by an observed cancellation rate when available', () => {
    const result = forecastOccupancy(
      history,
      [
        {
          date: '2026-12-01',
          capacity: 26,
          bookedNights: 20,
          bookedValue: 2000000,
          effectiveNightlyPrice: 100000,
        },
      ],
      0.25,
    );
    expect(result.points[0].cancellationAdjustedBookedNights).toBe(15);
    expect(result.points[0].forecastNights).toBe(15);
    expect(result.points[0].stayValue).toBe(1500000);
  });
});
