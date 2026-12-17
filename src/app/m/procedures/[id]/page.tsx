import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDayOfInstant } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ProcedureForm } from "@/components/procedure/procedure-form";
import { deleteProcedure } from "../../actions";

export default async function ProcedurePage({ params }: PageProps<"/m/procedures/[id]">) {
  const { id } = await params;
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const { data: r } = await supabase
    .from("procedure_records")
    .select("*, pigments:procedure_pigments(*), client:clients(id, full_name), visit:appointments(id, starts_at)")
    .eq("id", id)
    .eq("master_id", master.id)
    .maybeSingle();
  if (!r) notFound();
  const back = `/m/clients/${r.client_id}`;

  return (
    <>
      <PageHeader title={t.procedure.title} subtitle={r.client?.full_name} backHref={back} />
      {r.visit ? (
        <Link href={`/m/appointments/${r.visit.id}`} className="-mt-2 mb-4 block text-sm text-primary">
          {t.procedure.fromVisit}: {fmtDayOfInstant(r.visit.starts_at, master.timezone, locale)}
        </Link>
      ) : null}
      <ProcedureForm
        back={back}
        value={{
          id: r.id,
          clientId: r.client_id,
          performedOn: r.performed_on,
          zone: r.zone,
          technique: r.technique,
          needle: r.needle,
          voltage: r.voltage,
          notes: r.notes,
          correctionWeeks: r.correction_weeks_min && r.correction_weeks_max ? [r.correction_weeks_min, r.correction_weeks_max] : null,
          refreshMonths: r.refresh_months_min && r.refresh_months_max ? [r.refresh_months_min, r.refresh_months_max] : null,
          pigments: [...r.pigments]
            .sort((a, b) => a.position - b.position)
            .map((p) => ({ brand: p.brand ?? "", color: p.color_name ?? "", batch: p.batch_number ?? "", mix: p.mix_ratio ?? "" })),
        }}
      />
      <ActionForm action={deleteProcedure} className="mt-6">
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="client_id" value={r.client_id} />
        <SubmitButton variant="ghost" className="text-destructive">{t.procedure.delete}</SubmitButton>
      </ActionForm>
    </>
  );
}
