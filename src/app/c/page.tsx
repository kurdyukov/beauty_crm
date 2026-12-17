import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDateTime, nowMs } from "@/lib/time";
import { PageHeader, Section, Empty } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AppointmentRow } from "@/components/appointment-row";
import { RequestStatusBadge } from "@/components/status-badge";
import { ToastOnLoad } from "@/components/toast-on-load";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { markNoticesRead, withdrawRequest } from "./actions";

export default async function ClientHome({ searchParams }: PageProps<"/c">) {
  const { supabase, client, master } = await requireClient();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const tz = master.timezone;
  const now = new Date().toISOString();

  const [upcomingRes, pastRes, requestsRes, noticesRes] = await Promise.all([
    supabase.from("appointments").select("*, service:services(name)").eq("client_id", client.id)
      .eq("status", "confirmed").gte("ends_at", now).order("starts_at"),
    supabase.from("appointments").select("*, service:services(name)").eq("client_id", client.id)
      .lt("starts_at", now).order("starts_at", { ascending: false }).limit(20),
    supabase.from("booking_requests").select("*, service:services(name)").eq("client_id", client.id)
      .eq("status", "pending").order("requested_starts_at"),
    supabase.from("client_notifications").select("*").eq("client_id", client.id).is("read_at", null).order("created_at"),
  ]);
  const upcoming = upcomingRes.data ?? [];
  const requests = requestsRes.data ?? [];
  const notices = noticesRes.data ?? [];
  const pendingMoves = new Set(requests.filter((r) => r.kind === "change").map((r) => r.appointment_id));
  const done = sp.done === "booked" ? t.client.doneBooked : sp.done === "requested" ? t.client.doneRequested : sp.done === "moved" ? t.client.doneMoved : undefined;

  return (
    <>
      <ToastOnLoad message={done} />
      <PageHeader title={t.client.hello(client.first_name ?? client.full_name.split(" ")[0])} subtitle={t.client.yourMaster(master.business_name || master.display_name)} />

      {notices.length ? (
        <Card className="mb-6 grid gap-2 border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="font-medium">{t.client.movedNotice}</div>
          {notices.map((n) => (
            <div key={n.id} className="text-sm tabular-nums">
              {t.client.movedFromTo(fmtDateTime(n.old_starts_at, tz, locale), fmtDateTime(n.new_starts_at, tz, locale))}
            </div>
          ))}
          <ActionForm action={markNoticesRead}>
            <input type="hidden" name="ids" value={notices.map((n) => n.id).join(",")} />
            <SubmitButton size="sm" variant="outline">{t.client.gotIt}</SubmitButton>
          </ActionForm>
        </Card>
      ) : null}

      <Section title={t.client.upcoming}>
        {upcoming.length ? (
          <div className="grid gap-2">
            {upcoming.map((a) => (
              <div key={a.id} className="grid gap-1">
                <AppointmentRow startsAt={a.starts_at} endsAt={a.ends_at} tz={tz} title={a.service?.name ?? t.appointment.title} subtitle={a.notes} zone={a.zone} showDay />
                <div className="px-1 text-right text-xs">
                  {pendingMoves.has(a.id) ? (
                    <span className="text-muted-foreground">{t.client.movePending}</span>
                  ) : Date.parse(a.starts_at) > nowMs() ? (
                    <Link href={`/c/appointments/${a.id}/move`} className="text-primary">{t.client.askMove}</Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-3">
            <Empty>{t.client.noUpcoming}</Empty>
            <Link href="/c/book" className={buttonVariants({ size: "lg" })}><CalendarPlus /> {t.client.bookNow}</Link>
          </div>
        )}
      </Section>

      {requests.length ? (
        <Section title={t.client.yourRequests}>
          <div className="grid gap-2">
            {requests.map((r) => (
              <Card key={r.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium tabular-nums">{fmtDateTime(r.requested_starts_at, tz, locale)}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {r.kind === "change" ? t.requests.change : r.service?.name}
                  </div>
                </div>
                <RequestStatusBadge status={r.status} />
                <ActionForm action={withdrawRequest} className="block">
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton size="sm" variant="ghost">{t.client.withdraw}</SubmitButton>
                </ActionForm>
              </Card>
            ))}
          </div>
        </Section>
      ) : null}

      {pastRes.data?.length ? (
        <Section title={t.client.past}>
          <div className="grid gap-2">
            {pastRes.data.map((a) => (
              <AppointmentRow key={a.id} startsAt={a.starts_at} endsAt={a.ends_at} tz={tz} title={a.service?.name ?? t.appointment.title} zone={a.zone} status={a.status} showDay />
            ))}
          </div>
        </Section>
      ) : null}
      {upcoming.length ? (
        <Link href="/c/book" className={buttonVariants({ variant: "outline", className: "w-full" })}><CalendarPlus /> {t.client.bookNow}</Link>
      ) : null}
    </>
  );
}
