import Link from "next/link";
import { CalendarCheck, CalendarOff, ChevronRight, Clock, Sparkles } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader, Section } from "@/components/page-header";
import { SignOutButton } from "@/components/sign-out";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SettingsGroup, SettingsRow } from "./settings-ui";

/** Settings menu: grouped rows, each opening its own page. */
export default async function SettingsPage() {
  const { master } = await requireMaster();
  const { t } = await getI18n();
  const s = t.settings;
  const initial = master.display_name.trim().charAt(0).toUpperCase();

  return (
    <>
      <PageHeader title={s.title} />
      <Link href="/m/settings/profile" className="mb-6 flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs hover:bg-muted/50 active:bg-muted">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-lg font-semibold text-primary">{initial}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{master.display_name}</span>
          <span className="block truncate text-sm text-muted-foreground">{master.business_name || master.address || s.profileHint}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>

      <SettingsGroup>
        <SettingsRow href="/m/settings/services" icon={Sparkles} label={s.services} value={s.servicesHint} />
        <SettingsRow href="/m/settings/hours" icon={Clock} label={s.hours} value={s.hoursHint} />
        <SettingsRow href="/m/settings/time-off" icon={CalendarOff} label={s.timeOff} value={s.timeOffHint} />
        <SettingsRow href="/m/settings/booking" icon={CalendarCheck} label={s.booking} value={s.bookingHint} />
      </SettingsGroup>

      <Section title={t.language.title}>
        <LanguageSwitcher />
        <p className="mt-2 px-1 text-xs text-muted-foreground">{t.language.hint}</p>
      </Section>
      <SignOutButton />
    </>
  );
}
