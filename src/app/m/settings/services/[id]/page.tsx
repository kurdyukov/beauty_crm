import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ServiceForm } from "../service-form";
import { setServiceActive } from "../../../actions";

export default async function EditServicePage({ params }: PageProps<"/m/settings/services/[id]">) {
  const { id } = await params;
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { data: service } = await supabase.from("services").select("*").eq("id", id).eq("master_id", master.id).maybeSingle();
  if (!service) notFound();
  return (
    <>
      <PageHeader title={t.services.edit} backHref="/m/settings/services" />
      <ServiceForm service={service} currency={master.currency} />
      <ActionForm action={setServiceActive} className="mt-4">
        <input type="hidden" name="id" value={service.id} />
        <input type="hidden" name="active" value={service.is_active ? "0" : "1"} />
        <SubmitButton variant="ghost" className="text-muted-foreground">{service.is_active ? t.services.archive : t.services.restore}</SubmitButton>
      </ActionForm>
    </>
  );
}
