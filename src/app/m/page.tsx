import Link from "next/link";
import { CalendarDays, ChevronRight, Inbox, Plus, Users } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { visitTitle } from "@/lib/visit";
import { toReminder, type Reminder } from "@/lib/reminders";
import { ReminderList } from "@/components/procedure/reminder-list";
import { addDays, fmtDate, toInstant, today } from "@/lib/time";
import { PageHeader, Section, Empty } from "@/components/page-header";
import { AppointmentRow } from "@/components/appointment-row";
import { ToastOnLoad } from "@/components/toast-on-load";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default async function MasterHome({ searchParams }: PageProps<"/m">) {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const tz = master.timezone;
  const day = today(tz);
  const dayStart = toInstant(day, "00:00", tz).toISOString();
  const dayEnd = toInstant(addDays(day, 1), "00:00", tz).toISOString();
  const weekEnd = toInstant(addDays(day, 8), "00:00", tz).toISOString();
  const select = "*, client:clients(full_name), service:services(name)";

  const [todayRes, nextRes, pendingRes, clientsRes, hoursRes, servicesRes, remindersRes, followUpRes] = await Promise.all([
    supabase.from("appointments").select(select)
      .eq("master_id", master.id).gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at"),
    supabase.from("appointments").select(select)
      .eq("master_id", master.id).eq("status", "confirmed")
      .gte("starts_at", dayEnd).lt("starts_at", weekEnd).order("starts_at").limit(6),
    supabase.from("booking_requests").select("id", { count: "exact", head: true })
      .eq("master_id", master.id).eq("status", "pending"),
    supabase.from("clients").select("id, user_id, full_name, status").eq("master_id", master.id),
    supabase.from("availability_rules").select("id", { count: "exact", head: true }).eq("master_id", master.id),
    supabase.from("services").select("id", { count: "exact", head: true }).eq("master_id", master.id),
    supabase.from("procedure_reminders").select("*").eq("master_id", master.id)
      .in("status", ["due", "overdue"]).order("due_to").limit(30),
    supabase.from("services").select("id, zone, kind").eq("master_id", master.id).eq("is_active", true)
      .in("kind", ["correction", "refresh"]).order("position"),
  ]);
  const reminders = (remindersRes.data ?? []).map(toReminder);
  const allClients = clientsRes.data ?? [];
  const names = Object.fromEntries(allClients.map((c) => [c.id, c.full_name]));
  // "Book" opens a new visit for that client with the matching correction or refresh service.
  const bookHref = (r: Reminder) => {
    const service = (followUpRes.data ?? []).find((s) => s.kind === r.kind && s.zone === r.zone);
    return `/m/calendar/new?client=${r.clientId}${service ? `&service=${service.id}` : ""}`;
  };

  const visits = todayRes.data ?? [];
  const pending = pendingRes.count ?? 0;
  const clients = allClients.filter((c) => c.status === "active");
  const steps = [
    { done: (servicesRes.count ?? 0) > 0, label: t.dashboard.stepServices, href: "/m/settings/services" },
    { done: (hoursRes.count ?? 0) > 0, label: t.dashboard.stepHours, href: "/m/settings/hours" },
    { done: clients.length > 0, label: t.dashboard.stepClient, href: "/m/clients/new" },
    { done: clients.some((c) => c.user_id), label: t.dashboard.stepInvite, href: "/m/clients" },
  ];

  return (
    <>
      <ToastOnLoad message={typeof sp.ok === "string" ? sp.ok : undefined} />
      <PageHeader
        title={t.dashboard.greeting(master.display_name)}
        subtitle={fmtDate(day, locale, { weekday: "long", day: "numeric", month: "long" })}
        action={
          <Link href="/m/calendar/new" className={buttonVariants({ size: "sm" })}>
            <Plus /> {t.calendar.newVisit}
          </Link>
        }
      />

      {steps.some((s) => !s.done) ? (
        <Section title={t.dashboard.getStarted}>
          <Card className="divide-y divide-border">
            {steps.map((s, i) => (
              <Link key={s.href} href={s.href} className="flex items-center gap-3 p-3 text-sm">
                <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${s.done ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {s.done ? "✓" : i + 1}
                </span>
                <span className={s.done ? "flex-1 text-muted-foreground line-through" : "flex-1 font-medium"}>{s.label}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            ))}
          </Card>
        </Section>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3">
        <Link href="/m/requests">
          <Card className={`p-4 ${pending ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30" : ""}`}>
            <Inbox className="mb-2 size-5 text-muted-foreground" />
            <div className="text-2xl font-semibold tabular-nums">{pending}</div>
            <div className="text-xs text-muted-foreground">{t.dashboard.pendingRequests}</div>
          </Card>
        </Link>
        <Link href="/m/clients">
          <Card className="p-4">
            <Users className="mb-2 size-5 text-muted-foreground" />
            <div className="text-2xl font-semibold tabular-nums">{clients.length}</div>
            <div className="text-xs text-muted-foreground">{t.dashboard.activeClients}</div>
          </Card>
        </Link>
      </div>

      {reminders.length ? (
        <Section title={t.reminders.title}>
          <ReminderList reminders={reminders} names={names} bookHref={bookHref} tz={tz} today={day} />
        </Section>
      ) : null}

      <Section
        title={t.dashboard.todayVisits}
        action={<Link href="/m/calendar" className="flex items-center gap-1 text-sm text-primary"><CalendarDays className="size-4" />{t.nav.calendar}</Link>}
      >
        {visits.length ? (
          <div className="grid gap-2">
            {visits.map((a) => (
              <AppointmentRow key={a.id} href={`/m/appointments/${a.id}`} startsAt={a.starts_at} endsAt={a.ends_at} tz={tz}
                title={visitTitle(a, t)} subtitle={a.service?.name} zone={a.zone} status={a.status} />
            ))}
          </div>
        ) : (
          <Empty>{t.dashboard.noVisitsToday}</Empty>
        )}
      </Section>

      {nextRes.data?.length ? (
        <Section title={t.dashboard.next}>
          <div className="grid gap-2">
            {nextRes.data.map((a) => (
              <AppointmentRow key={a.id} href={`/m/appointments/${a.id}`} startsAt={a.starts_at} endsAt={a.ends_at} tz={tz}
                title={visitTitle(a, t)} subtitle={a.service?.name} zone={a.zone} showDay />
            ))}
          </div>
        </Section>
      ) : null}
    </>
  );
}
