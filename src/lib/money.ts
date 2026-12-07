export type Currency = "HTG" | "USD";

export interface Money { amountMinor: bigint; currency: Currency }

/** Never combine amounts with different currencies without an explicit conversion. */
export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new Error("CURRENCY_MISMATCH");
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function formatMoney(value: Money, locale = "fr-HT"): string {
  const divisor = value.currency === "HTG" ? 100n : 100n;
  const major = Number(value.amountMinor / divisor) + Number(value.amountMinor % divisor) / 100;
  return new Intl.NumberFormat(locale, { style: "currency", currency: value.currency }).format(major);
}
