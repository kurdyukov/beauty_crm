"use client";

import { createContext, useContext } from "react";
import { DEFAULT_LOCALE, getMessages, type Locale } from "./index";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Gives client components the language chosen on the server. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function useI18n() {
  const locale = useContext(LocaleContext);
  return { locale, t: getMessages(locale) };
}
