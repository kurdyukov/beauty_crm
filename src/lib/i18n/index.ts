import { en, type Messages } from "./en";
import { cs } from "./cs";
import { uk } from "./uk";

export type Locale = "uk" | "cs" | "en";

export const LOCALES: Locale[] = ["uk", "cs", "en"];

/** Ukrainian is the default: the app is made for Ukrainian-speaking masters. */
export const DEFAULT_LOCALE: Locale = "uk";

/** Each language named in itself, for the language switcher. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  uk: "Українська",
  cs: "Čeština",
  en: "English",
};

/** Name of the cookie that remembers the chosen language on this phone. */
export const LOCALE_COOKIE = "bcrm_locale";

const dictionaries: Record<Locale, Messages> = { uk, cs, en };

/** Interface text for a language. */
export function getMessages(locale: Locale = DEFAULT_LOCALE): Messages {
  return dictionaries[locale] ?? uk;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as string[]).includes(value);
}

/** Locale code for dates and times (Intl). en-GB gives 24-hour time and "15 Dec". */
export function intlLocale(locale: Locale): string {
  return locale === "cs" ? "cs-CZ" : locale === "uk" ? "uk-UA" : "en-GB";
}

/**
 * The best language for a browser's Accept-Language header
 * ("cs-CZ,cs;q=0.9,en;q=0.8"). Russian maps to Ukrainian; anything else we don't support falls back to Ukrainian.
 */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: tag.split("-")[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((w) => w.lang && w.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const w of wanted) {
    if (isLocale(w.lang)) return w.lang;
    if (w.lang === "ru") return "uk";
  }
  return DEFAULT_LOCALE;
}

export type { Messages };
