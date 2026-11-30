export type ForecastDayInput = {
  date: string;
  capacity: number;
  bookedNights: number;
  bookedValue: number;
  effectiveNightlyPrice: number | null;
};

export type HistoricalDay = { date: string; capacity: number; sold: number };

export function forecastOccupancy(
  history: HistoricalDay[],
  future: ForecastDayInput[],
  cancellationRate: number | null = null,
) {
  const byWeekday = new Map<number, number[]>();
  for (const day of history) {
    if (day.capacity <= 0) continue;
    const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
    byWeekday.set(weekday, [
      ...(byWeekday.get(weekday) ?? []),
      Math.min(1, day.sold / day.capacity),
    ]);
  }
  const enoughHistory =
    [...byWeekday.values()].every((values) => values.length >= 4) &&
    history.filter((day) => day.capacity > 0).length >= 28 &&
    history.reduce((sum, day) => sum + day.sold, 0) >= 10;
  return {
    status: enoughHistory
      ? ('PRELIMINARY' as const)
      : ('INSUFFICIENT_DATA' as const),
    validHistoricalDays: history.filter((day) => day.capacity > 0).length,
    points: future.map((day) => {
      if (day.capacity <= 0)
        return {
          ...day,
          cancellationAdjustedBookedNights: null,
          forecastNights: null,
          occupancyPercent: null,
          stayValue: null,
          lower: null,
          upper: null,
        };
      const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const samples = byWeekday.get(weekday) ?? [];
      const baselineRate =
        samples.length >= 4
          ? samples.reduce((a, b) => a + b, 0) / samples.length
          : null;
      const observedCancellationRate =
        cancellationRate === null
          ? null
          : Math.min(1, Math.max(0, cancellationRate));
      const adjustedBookedNights =
        observedCancellationRate === null
          ? day.bookedNights
          : Math.round(day.bookedNights * (1 - observedCancellationRate));
      // Confirmed bookings are a strong signal; an observed cancellation rate adjusts the signal when available.
      const estimate =
        !enoughHistory || baselineRate === null
          ? null
          : Math.min(
              day.capacity,
              Math.max(
                adjustedBookedNights,
                Math.round(baselineRate * day.capacity),
              ),
            );
      const extraNights =
        estimate === null ? null : Math.max(0, estimate - adjustedBookedNights);
      return {
        ...day,
        cancellationAdjustedBookedNights:
          observedCancellationRate === null ? null : adjustedBookedNights,
        forecastNights: estimate,
        occupancyPercent:
          estimate === null ? null : (100 * estimate) / day.capacity,
        stayValue:
          extraNights === null || day.effectiveNightlyPrice === null
            ? null
            : Math.round(
                day.bookedValue * (1 - (observedCancellationRate ?? 0)) +
                  extraNights * day.effectiveNightlyPrice,
              ),
        // No calibrated intervals without leakage-safe rolling-origin validation.
        lower: null,
        upper: null,
      };
    }),
  };
}
