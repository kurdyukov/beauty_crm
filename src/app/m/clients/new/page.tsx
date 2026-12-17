import { getI18n } from "@/lib/i18n/server";
import { requireMaster } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ClientFields } from "../client-fields";
import { addClient } from "../../actions";

export default async function NewClientPage() {
  await requireMaster();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.clients.new} backHref="/m/clients" />
      <ActionForm action={addClient}>
        <ClientFields />
        <SubmitButton size="lg">{t.clients.add}</SubmitButton>
      </ActionForm>
    </>
  );
}
