import { requireClient } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader, Section } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SignOutButton } from "@/components/sign-out";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { updateMyInfo } from "../actions";

export default async function ClientProfilePage() {
  const { client, master } = await requireClient();
  const { t } = await getI18n();
  const opt = (l: string) => `${l} (${t.common.optional})`;
  return (
    <>
      <PageHeader title={t.client.profileTitle} subtitle={client.full_name} />
      <Section title={t.client.myDetails}>
        <Card className="p-4">
          <ActionForm action={updateMyInfo}>
            <Field label={opt(t.clients.phone)} htmlFor="phone"><Input id="phone" name="phone" type="tel" defaultValue={client.phone ?? ""} /></Field>
            <Field label={opt(t.clients.birthDate)} htmlFor="birth_date"><Input id="birth_date" name="birth_date" type="date" defaultValue={client.birth_date ?? ""} /></Field>
            <Field label={opt(t.clients.instagram)} htmlFor="instagram"><Input id="instagram" name="instagram" defaultValue={client.instagram ?? ""} placeholder="@" /></Field>
            <SubmitButton>{t.common.save}</SubmitButton>
          </ActionForm>
        </Card>
      </Section>
      <Section title={t.client.masterContact}>
        <Card className="grid gap-1 p-4 text-sm">
          <div className="font-medium">{master.display_name}{master.business_name ? ` · ${master.business_name}` : ""}</div>
          {master.address ? <div className="text-muted-foreground">{master.address}</div> : null}
          {master.phone ? <a href={`tel:${master.phone.replace(/\s/g, "")}`} className="text-primary">{master.phone}</a> : null}
          {master.instagram ? <a href={`https://instagram.com/${master.instagram.replace(/^@/, "")}`} className="text-primary" target="_blank" rel="noreferrer">{master.instagram}</a> : null}
        </Card>
      </Section>
      <Section title={t.language.title}>
        <LanguageSwitcher />
      </Section>
      <SignOutButton />
    </>
  );
}
