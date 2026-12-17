import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { localDate, today } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { ProcedureForm } from "@/components/procedure/procedure-form";
import { DEFAULT_CORRECTION_WEEKS, DEFAULT_REFRESH_MONTHS } from "@/lib/reminders";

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
    ? await supabase.from("appointments")
        .select("id, starts_at, zone, kind, service:services(correction_weeks_min, correction_weeks_max, refresh_months_min, refresh_months_max)")
        .eq("id", appointmentId).eq("client_id", id).maybeSingle()
    : { data: null };
  const back = visit ? `/m/appointments/${visit.id}` : `/m/clients/${id}`;

  // Reminders: a primary procedure gets both; a correction or refresh only the
  // next refresh. The service's own windows win over the defaults.
  const svc = visit?.service;
  const followUp = visit?.kind === "correction" || visit?.kind === "refresh";
  const correctionWeeks: [number, number] | null = followUp || visit?.kind === "consultation" || visit?.kind === "removal"
    ? null
    : svc?.correction_weeks_min && svc.correction_weeks_max ? [svc.correction_weeks_min, svc.correction_weeks_max] : DEFAULT_CORRECTION_WEEKS;
  const refreshMonths: [number, number] | null = visit?.kind === "consultation" || visit?.kind === "removal"
    ? null
    : svc?.refresh_months_min && svc.refresh_months_max ? [svc.refresh_months_min, svc.refresh_months_max] : DEFAULT_REFRESH_MONTHS;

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
          correctionWeeks,
          refreshMonths,
        }}
      />
    </>
  );
}
