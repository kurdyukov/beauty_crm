import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { visitTitle } from "@/lib/visit";
import { fmtMoney } from "@/lib/money";
import { fmtDate, fmtDateTime, fmtDayOfInstant, fmtTime, fmtTimeRange, localDate, nowMs, today } from "@/lib/time";
import { toReminder } from "@/lib/reminders";
import { PageHeader, Section } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AppointmentStatusBadge } from "@/components/status-badge";
import { ToastOnLoad } from "@/components/toast-on-load";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Plus } from "lucide-react";
import { ProcedureCard } from "@/components/procedure/procedure-card";
import { moveAppointment, setAppointmentStatus, updateAppointmentDetails } from "../../actions";

export default async function AppointmentPage({ params, searchParams }: PageProps<"/m/appointments/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const tz = master.timezone;

  const { data: a } = await supabase
    .from("appointments")
    .select("*, client:clients(id, full_name, phone), service:services(name)")
    .eq("id", id)
    .eq("master_id", master.id)
    .maybeSingle();
  if (!a) notFound();
  const [{ data: privateNote }, { data: corrects }, { data: clients }, { data: procedures }] = await Promise.all([
    supabase.from("appointment_private_notes").select("body").eq("appointment_id", id).maybeSingle(),
    a.corrects_appointment_id
      ? supabase.from("appointments").select("id, starts_at").eq("id", a.corrects_appointment_id).maybeSingle()
      : Promise.resolve({ data: null }),
    // A visit without a client can be linked to one here.
    a.client_id
      ? Promise.resolve({ data: null })
      : supabase.from("clients").select("id, full_name").eq("master_id", master.id).eq("status", "active").order("full_name"),
    supabase.from("procedure_records").select("*, pigments:procedure_pigments(*)").eq("appointment_id", id).order("zone"),
  ]);
  const { data: reminderRows } = procedures?.length
    ? await supabase.from("procedure_reminders").select("*").in("record_id", procedures.map((r) => r.id))
    : { data: [] };
  const reminders = (reminderRows ?? []).map(toReminder);

  const minutes = Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000);
  const upcoming = Date.parse(a.starts_at) > nowMs();
  const hoursBefore = (Date.parse(a.starts_at) - nowMs()) / 3_600_000;
  const lateByDefault = hoursBefore < master.late_cancel_hours;
  const money = (n: number | null) => fmtMoney(n, master.currency, locale);

  return (
    <>
      <ToastOnLoad message={typeof sp.ok === "string" ? sp.ok : undefined} />
      <PageHeader title={visitTitle(a, t)} backHref="/m/calendar" subtitle={a.service?.name} />

      <Card className="mb-6 grid gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm text-muted-foreground">{fmtDate(localDate(a.starts_at, tz), locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
            <div className="text-2xl font-semibold tabular-nums">{fmtTimeRange(a.starts_at, a.ends_at, tz, locale)}</div>
          </div>
          <AppointmentStatusBadge status={a.status} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {a.zone ? <Badge variant="secondary">{t.zone[a.zone]}</Badge> : null}
          {a.kind ? <Badge variant="secondary">{t.kind[a.kind]}</Badge> : null}
          <Badge variant="secondary">{t.appointment.origin[a.origin]}</Badge>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-muted-foreground">{t.appointment.price}</dt>
          <dd className="text-right font-medium tabular-nums">{a.price != null ? money(a.price) : "—"}</dd>
          <dt className="text-muted-foreground">{t.appointment.deposit}</dt>
          <dd className="text-right font-medium tabular-nums">{a.deposit_amount ? money(a.deposit_amount) : "—"}</dd>
          {corrects ? (
            <>
              <dt className="text-muted-foreground">{t.appointment.correctionOf}</dt>
              <dd className="text-right">
                <Link className="text-primary" href={`/m/appointments/${corrects.id}`}>{fmtDayOfInstant(corrects.starts_at, tz, locale)}</Link>
              </dd>
            </>
          ) : null}
        </dl>
        {a.client ? (
          <Link href={`/m/clients/${a.client.id}`} className="text-sm text-primary">{a.client.full_name}{a.client.phone ? ` · ${a.client.phone}` : ""}</Link>
        ) : null}
        {a.status === "cancelled" && a.cancelled_by ? (
          <p className="rounded-xl bg-muted p-3 text-sm">
            {t.appointment.cancelledBy[a.cancelled_by]}
            {a.is_late_cancellation ? ` (${t.appointment.late})` : ""}
            {a.cancelled_at ? `, ${fmtDateTime(a.cancelled_at, tz, locale)}` : ""}
            {a.cancellation_reason ? `: ${a.cancellation_reason}` : ""}
          </p>
        ) : null}
      </Card>

      <Section title={t.appointment.title}>
        {a.status === "confirmed" ? (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <ActionForm action={setAppointmentStatus}>
                <input type="hidden" name="id" value={a.id} />
                <SubmitButton name="action" value="completed" className="w-full">{t.appointment.markCompleted}</SubmitButton>
              </ActionForm>
              <ActionForm action={setAppointmentStatus}>
                <input type="hidden" name="id" value={a.id} />
                <SubmitButton name="action" value="no_show" variant="outline" className="w-full">{t.appointment.markNoShow}</SubmitButton>
              </ActionForm>
            </div>
            <Card className="p-4">
              <ActionForm action={setAppointmentStatus} className="gap-3">
                <input type="hidden" name="id" value={a.id} />
                <Input name="reason" placeholder={`${t.appointment.cancelReason} (${t.common.optional})`} />
                {upcoming ? (
                  <label className="flex items-start gap-3 text-sm">
                    <input type="checkbox" name="late" defaultChecked={lateByDefault} className="mt-0.5 size-5 accent-[var(--primary)]" />
                    {t.appointment.lateCancel(master.late_cancel_hours)}
                  </label>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <SubmitButton name="action" value="cancel_client" variant="outline">{t.appointment.cancelByClient}</SubmitButton>
                  <SubmitButton name="action" value="cancel_master" variant="outline">{t.appointment.cancelByMaster}</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          </div>
        ) : (
          <ActionForm action={setAppointmentStatus}>
            <input type="hidden" name="id" value={a.id} />
            <SubmitButton name="action" value="confirmed" variant="outline">{t.appointment.reopen}</SubmitButton>
          </ActionForm>
        )}
      </Section>

      {a.status === "confirmed" ? (
        <Section title={t.appointment.move}>
          <Card className="p-4">
            <ActionForm action={moveAppointment} className="gap-3">
              <input type="hidden" name="id" value={a.id} />
              <div className="grid grid-cols-3 gap-2">
                <Input name="date" type="date" defaultValue={localDate(a.starts_at, tz)} required aria-label={t.appointment.date} className="col-span-3 sm:col-span-1" />
                <Input name="time" type="time" step={900} defaultValue={fmtTime(a.starts_at, tz, "en")} required aria-label={t.appointment.time} className="col-span-2 sm:col-span-1" />
                <Input name="minutes" type="number" min={10} max={600} step={5} defaultValue={minutes} required aria-label={t.appointment.duration} />
              </div>
              <SubmitButton variant="outline">{t.appointment.move}</SubmitButton>
            </ActionForm>
          </Card>
        </Section>
      ) : null}

      <Section
        title={t.procedure.forVisit}
        action={a.client_id ? (
          <Link href={`/m/clients/${a.client_id}/procedures/new?appointment=${a.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary">
            <Plus className="size-4" /> {t.procedure.add}
          </Link>
        ) : null}
      >
        {procedures?.length ? (
          <div className="grid gap-2">{procedures.map((r) => (
            <ProcedureCard key={r.id} record={r} reminders={reminders.filter((x) => x.recordId === r.id)} tz={tz} today={today(tz)} />
          ))}</div>
        ) : a.client_id ? null : (
          <p className="text-sm text-muted-foreground">{t.procedure.needsClient}</p>
        )}
      </Section>

      <Section title={t.appointment.details}>
        <Card className="p-4">
          <ActionForm action={updateAppointmentDetails}>
            <input type="hidden" name="id" value={a.id} />
            {clients ? (
              <>
                <Field label={t.appointment.client} htmlFor="client_id">
                  <NativeSelect id="client_id" name="client_id" defaultValue="">
                    <option value="">{t.appointment.noClient}</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </NativeSelect>
                </Field>
                <Field label={`${t.appointment.guestName} (${t.common.optional})`} htmlFor="guest_name" hint={t.appointment.guestNameHint}>
                  <Input id="guest_name" name="guest_name" maxLength={120} defaultValue={a.guest_name ?? ""} />
                </Field>
              </>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label={`${t.appointment.price}, ${master.currency}`} htmlFor="price">
                <Input id="price" name="price" inputMode="decimal" defaultValue={a.price ?? ""} />
              </Field>
              <Field label={`${t.appointment.deposit}, ${master.currency}`} htmlFor="deposit_amount">
                <Input id="deposit_amount" name="deposit_amount" inputMode="decimal" defaultValue={a.deposit_amount ?? ""} />
              </Field>
            </div>
            <Field label={t.appointment.location} htmlFor="location">
              <Input id="location" name="location" defaultValue={a.location ?? ""} />
            </Field>
            <Field label={t.appointment.notes} htmlFor="notes" hint={t.appointment.notesHint}>
              <Textarea id="notes" name="notes" defaultValue={a.notes ?? ""} />
            </Field>
            <Field label={t.appointment.privateNote} htmlFor="private_note" hint={t.appointment.privateNoteHint}>
              <Textarea id="private_note" name="private_note" defaultValue={privateNote?.body ?? ""} />
            </Field>
            <SubmitButton>{t.common.save}</SubmitButton>
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
