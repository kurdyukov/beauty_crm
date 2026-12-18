import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDate, fmtDateTime, today } from "@/lib/time";
import { signedPhotoUrls } from "@/lib/photos";
import { PhotoConsent } from "@/components/procedure/photo-consent";
import { PhotoGrid } from "@/components/procedure/photo-grid";
import { toReminder } from "@/lib/reminders";
import { PageHeader, Section, Empty } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AppointmentRow } from "@/components/appointment-row";
import { ToastOnLoad } from "@/components/toast-on-load";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { ClientFields } from "../client-fields";
import { InviteLink } from "./invite-link";
import { ProcedureCard } from "@/components/procedure/procedure-card";
import { instagramUrl } from "@/lib/instagram";
import { addClientNote, setClientActive, updateClient } from "../../actions";

export default async function ClientPage({ params, searchParams }: PageProps<"/m/clients/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const tz = master.timezone;

  const { data: client } = await supabase.from("clients").select("*").eq("id", id).eq("master_id", master.id).maybeSingle();
  if (!client) notFound();
  const [visitsRes, notesRes, proceduresRes, remindersRes, photosRes] = await Promise.all([
    supabase.from("appointments").select("*, service:services(name)").eq("client_id", id).order("starts_at", { ascending: false }).limit(50),
    supabase.from("client_notes").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase.from("procedure_records").select("*, pigments:procedure_pigments(*)").eq("client_id", id)
      .order("performed_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("procedure_reminders").select("*").eq("client_id", id),
    supabase.from("procedure_photos").select("id, kind, thumb_path, storage_path, record_id, created_at").eq("client_id", id)
      .order("created_at", { ascending: false }).limit(120),
  ]);
  const photos = photosRes.data ?? [];
  const photoUrls = await signedPhotoUrls(supabase, photos.flatMap((p) => [p.thumb_path, p.storage_path]));
  const reminders = (remindersRes.data ?? []).map(toReminder);
  const day = today(tz);
  const procedures = proceduresRes.data ?? [];
  const visits = visitsRes.data ?? [];
  const active = client.status === "active";

  return (
    <>
      <ToastOnLoad message={typeof sp.ok === "string" ? sp.ok : undefined} />
      <PageHeader
        title={client.full_name}
        backHref="/m/clients"
        subtitle={
          <>
            {client.instagram ? (
              <a href={instagramUrl(client.instagram)} target="_blank" rel="noopener noreferrer" className="text-primary">@{client.instagram}</a>
            ) : null}
            {client.instagram ? " · " : ""}
            {client.user_id ? t.clients.linked : t.clients.noApp}
          </>
        }
        action={active ? (
          <Link href={`/m/calendar/new?client=${client.id}`} className={buttonVariants({ size: "sm" })}><Plus /> {t.clients.newVisit}</Link>
        ) : null}
      />

      {!client.user_id && active ? (
        <Section title={t.clients.invite}>
          <Card className="p-4">
            <InviteLink clientId={client.id} masterName={master.display_name} hasLink={!!client.invite_expires_at} />
          </Card>
        </Section>
      ) : null}

      <Section
        title={t.clients.procedures}
        action={<Link href={`/m/clients/${client.id}/procedures/new`} className="inline-flex items-center gap-1 text-sm font-medium text-primary"><Plus className="size-4" /> {t.procedure.add}</Link>}
      >
        {procedures.length ? (
          <div className="grid gap-2">
            {procedures.map((r) => (
              <ProcedureCard key={r.id} record={r} reminders={reminders.filter((x) => x.recordId === r.id)} tz={tz} today={day} />
            ))}
          </div>
        ) : (
          <Empty>{t.clients.noProcedures}</Empty>
        )}
      </Section>

      <Section title={t.photos.timeline}>
        <Card className="grid gap-4 p-4">
          {procedures
            .filter((r) => photos.some((p) => p.record_id === r.id))
            .map((r) => (
              <div key={r.id}>
                <Link href={`/m/procedures/${r.id}`} className="mb-2 block text-sm font-medium">
                  {fmtDate(r.performed_on, locale, { day: "numeric", month: "short", year: "numeric" })} · {t.zone[r.zone]}
                </Link>
                <PhotoGrid
                  photos={photos
                    .filter((p) => p.record_id === r.id)
                    .reverse()
                    .map((p) => ({ id: p.id, kind: p.kind, thumbUrl: photoUrls[p.thumb_path], fullUrl: photoUrls[p.storage_path] }))}
                />
              </div>
            ))}
          {photos.length ? null : <p className="text-sm text-muted-foreground">{t.photos.empty}</p>}
          <PhotoConsent clientId={client.id} consentAt={client.photo_consent_at} tz={tz} />
        </Card>
      </Section>

      <Section title={t.clients.visits}>
        {visits.length ? (
          <div className="grid gap-2">
            {visits.map((a) => (
              <AppointmentRow key={a.id} href={`/m/appointments/${a.id}`} startsAt={a.starts_at} endsAt={a.ends_at} tz={tz}
                title={a.service?.name ?? (a.kind ? t.kind[a.kind] : t.appointment.title)} zone={a.zone} status={a.status} showDay />
            ))}
          </div>
        ) : (
          <Empty>{t.clients.noVisits}</Empty>
        )}
      </Section>

      <Section title={t.clients.notes}>
        <Card className="grid gap-3 p-4">
          <p className="text-xs text-muted-foreground">{t.clients.notesHint}</p>
          <ActionForm action={addClientNote} resetOnSuccess className="gap-2">
            <input type="hidden" name="client_id" value={client.id} />
            <Textarea name="body" required />
            <SubmitButton variant="outline">{t.clients.addNote}</SubmitButton>
          </ActionForm>
          {(notesRes.data ?? []).map((n) => (
            <div key={n.id} className="rounded-xl bg-muted p-3 text-sm">
              <div className="mb-1 text-xs text-muted-foreground">{fmtDateTime(n.created_at, tz, locale)}</div>
              <div className="whitespace-pre-wrap">{n.body}</div>
            </div>
          ))}
        </Card>
      </Section>

      <Section title={t.common.edit}>
        <Card className="p-4">
          <ActionForm action={updateClient}>
            <input type="hidden" name="id" value={client.id} />
            <ClientFields client={client} />
            <SubmitButton>{t.common.save}</SubmitButton>
          </ActionForm>
        </Card>
      </Section>

      <ActionForm action={setClientActive}>
        <input type="hidden" name="id" value={client.id} />
        <input type="hidden" name="active" value={active ? "0" : "1"} />
        <SubmitButton variant="ghost" className="text-muted-foreground">{active ? t.clients.deactivate : t.clients.activate}</SubmitButton>
      </ActionForm>
    </>
  );
}
