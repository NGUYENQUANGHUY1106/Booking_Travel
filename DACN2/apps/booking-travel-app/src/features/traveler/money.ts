export type DisplayCurrency = "VND" | "USD";
export type DisplayLanguage = "vi" | "en";

export function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}

export function formatDisplayPrice(
  amount: number | string,
  originalCurrency: string,
  settings: {
    displayLanguage: DisplayLanguage;
    displayCurrency: DisplayCurrency;
  },
  rate?: { vndPerUsd: number; expiresAt: string } | null,
  now = Date.now(),
) {
  const value = Number(amount);
  if (!Number.isFinite(value) || String(amount).trim() === "") return "—";
  const locale = settings.displayLanguage === "en" ? "en-US" : "vi-VN";

  if (
    originalCurrency === "VND" &&
    settings.displayCurrency === "USD" &&
    rate &&
    Number.isFinite(rate.vndPerUsd) &&
    rate.vndPerUsd > 0 &&
    Date.parse(rate.expiresAt) > now
  ) {
    return `≈ ${new Intl.NumberFormat(locale, { style: "currency", currency: "USD" }).format(value / rate.vndPerUsd)}`;
  }

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: originalCurrency,
  }).format(value);
}
