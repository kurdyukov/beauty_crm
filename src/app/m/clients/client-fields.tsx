import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { getI18n } from "@/lib/i18n/server";
import { LANGUAGE_NAMES, LOCALES } from "@/lib/i18n";
import type { Client } from "@/lib/types";

export async function ClientFields({ client }: { client?: Client }) {
  const { t } = await getI18n();
  const opt = (label: string) => `${label} (${t.common.optional})`;
  return (
    <>
      <Field label={t.clients.instagram} htmlFor="instagram" hint={t.clients.instagramHint}>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">@</span>
          <Input id="instagram" name="instagram" defaultValue={client?.instagram ?? ""} autoComplete="off" autoCapitalize="none" spellCheck={false} className="pl-7" />
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.clients.firstName} htmlFor="first_name">
          <Input id="first_name" name="first_name" defaultValue={client?.first_name ?? ""} autoComplete="off" />
        </Field>
        <Field label={t.clients.lastName} htmlFor="last_name">
          <Input id="last_name" name="last_name" defaultValue={client?.last_name ?? ""} autoComplete="off" />
        </Field>
      </div>
      <Field label={opt(t.clients.phone)} htmlFor="phone">
        <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={client?.phone ?? ""} autoComplete="off" />
      </Field>
      <Field label={opt(t.clients.email)} htmlFor="email">
        <Input id="email" name="email" type="email" inputMode="email" defaultValue={client?.email ?? ""} autoComplete="off" />
      </Field>
      <Field label={opt(t.clients.birthDate)} htmlFor="birth_date">
        <Input id="birth_date" name="birth_date" type="date" defaultValue={client?.birth_date ?? ""} />
      </Field>
      <Field label={opt(t.clients.source)} htmlFor="source">
        <Input id="source" name="source" defaultValue={client?.source ?? ""} />
      </Field>
      <Field label={t.clients.language} htmlFor="preferred_locale">
        <NativeSelect id="preferred_locale" name="preferred_locale" defaultValue={client?.preferred_locale ?? ""}>
          <option value="">{t.clients.languageAuto}</option>
          {LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
        </NativeSelect>
      </Field>
    </>
  );
}
