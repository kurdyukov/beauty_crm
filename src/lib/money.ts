import { intlLocale, type Locale } from "@/lib/i18n";

/** "4 500 Kč" in Czech and Ukrainian, "CZK 4,500" in English. No decimals for whole amounts. */
export function fmtMoney(amount: number | null | undefined, currency: string, locale: Locale): string {
  const value = Number(amount ?? 0);
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** A form field as a number, or null when empty or not a number. */
export function numberField(form: FormData, key: string): number | null {
  const raw = String(form.get(key) ?? "").trim().replace(",", ".").replace(/\s/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
