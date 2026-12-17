import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { localDate, today } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { ProcedureForm } from "@/components/procedure/procedure-form";

// New procedure record for a client. Opened from a visit, it takes that
// visit's date and zone and links to it.
export default async function NewProcedurePage({ params, searchParams }: PageProps<"/m/clients/[id]/procedures/new">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { data: client } = await supabase.from("clients").select("id, full_name").eq("id", id).eq("master_id", master.id).maybeSingle();
  if (!client) notFound();

  const appointmentId = typeof sp.appointment === "string" ? sp.appointment : null;
  const { data: visit } = appointmentId
    ? await supabase.from("appointments").select("id, starts_at, zone").eq("id", appointmentId).eq("client_id", id).maybeSingle()
    : { data: null };
  const back = visit ? `/m/appointments/${visit.id}` : `/m/clients/${id}`;

  return (
    <>
      <PageHeader title={t.procedure.new} subtitle={client.full_name} backHref={back} />
      <ProcedureForm
        back={back}
        value={{
          clientId: id,
          appointmentId: visit?.id ?? null,
          performedOn: visit ? localDate(visit.starts_at, master.timezone) : today(master.timezone),
          zone: visit?.zone ?? "brows",
          pigments: [],
        }}
      />
    </>
  );
}
