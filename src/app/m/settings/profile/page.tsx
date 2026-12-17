import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { updateProfile } from "../../actions";

export default async function ProfilePage() {
  const { master } = await requireMaster();
  const { t } = await getI18n();
  const s = t.settings;
  const opt = (l: string) => `${l} (${t.common.optional})`;
  return (
    <>
      <PageHeader title={s.profile} backHref="/m/settings" />
      <ActionForm action={updateProfile}>
        <Field label={s.displayName} htmlFor="display_name"><Input id="display_name" name="display_name" defaultValue={master.display_name} required /></Field>
        <Field label={opt(s.businessName)} htmlFor="business_name"><Input id="business_name" name="business_name" defaultValue={master.business_name ?? ""} /></Field>
        <Field label={opt(s.phone)} htmlFor="phone"><Input id="phone" name="phone" type="tel" defaultValue={master.phone ?? ""} /></Field>
        <Field label={opt(s.address)} htmlFor="address"><Input id="address" name="address" defaultValue={master.address ?? ""} /></Field>
        <Field label={opt(s.instagram)} htmlFor="instagram"><Input id="instagram" name="instagram" defaultValue={master.instagram ?? ""} placeholder="@" /></Field>
        <SubmitButton>{t.common.save}</SubmitButton>
      </ActionForm>
    </>
  );
}
