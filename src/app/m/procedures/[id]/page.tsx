import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDayOfInstant } from "@/lib/time";
import { PageHeader, Section } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { ToastOnLoad } from "@/components/toast-on-load";
import { PhotoConsent } from "@/components/procedure/photo-consent";
import { PhotoGrid } from "@/components/procedure/photo-grid";
import { PhotoUploader } from "@/components/procedure/photo-uploader";
import { signedPhotoUrls } from "@/lib/photos";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ProcedureForm } from "@/components/procedure/procedure-form";
import { deleteProcedure } from "../../actions";

export default async function ProcedurePage({ params, searchParams }: PageProps<"/m/procedures/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const { data: r } = await supabase
    .from("procedure_records")
    .select("*, pigments:procedure_pigments(*), client:clients(id, full_name, photo_consent_at), photos:procedure_photos(id, kind, storage_path, thumb_path, created_at), visit:appointments(id, starts_at)")
    .eq("id", id)
    .eq("master_id", master.id)
    .maybeSingle();
  if (!r) notFound();
  const back = `/m/clients/${r.client_id}`;
  const photos = [...r.photos].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const urls = await signedPhotoUrls(supabase, photos.flatMap((p) => [p.thumb_path, p.storage_path]));
  const consentAt = r.client?.photo_consent_at ?? null;

  return (
    <>
      <ToastOnLoad message={typeof sp.ok === "string" ? sp.ok : undefined} />
      <PageHeader title={t.procedure.title} subtitle={r.client?.full_name} backHref={back} />
      {r.visit ? (
        <Link href={`/m/appointments/${r.visit.id}`} className="-mt-2 mb-4 block text-sm text-primary">
          {t.procedure.fromVisit}: {fmtDayOfInstant(r.visit.starts_at, master.timezone, locale)}
        </Link>
      ) : null}
      <Section title={t.photos.title}>
        <Card className="grid gap-4 p-4">
          {consentAt ? (
            <>
              <PhotoGrid
                editable
                photos={photos.map((p) => ({ id: p.id, kind: p.kind, thumbUrl: urls[p.thumb_path], fullUrl: urls[p.storage_path] }))}
              />
              <PhotoUploader recordId={r.id} />
            </>
          ) : (
            <PhotoConsent clientId={r.client_id} consentAt={null} tz={master.timezone} />
          )}
        </Card>
      </Section>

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
