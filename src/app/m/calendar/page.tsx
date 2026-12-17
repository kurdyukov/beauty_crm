import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { visitTitle } from "@/lib/visit";
import { addDays, fmtDate, fmtTimeRange, hhmm, isoWeekday, isValidDate, localDate, startOfWeek, toInstant, today } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { AppointmentRow } from "@/components/appointment-row";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cookies } from "next/headers";
import { CAL_LAYOUT_COOKIE, CAL_VIEW_COOKIE, isCalLayout, isCalView } from "@/lib/calendar";
import { LayoutSwitch, RememberCalendar } from "@/components/calendar/layout-switch";
import { GridView } from "./grid-view";

// Two layouts, remembered per device: the week list (built for a phone
// screen) and a time grid with Day / 3 days / Work week / Week / Month views.
export default async function CalendarPage(props: PageProps<"/m/calendar">) {
  const sp = await props.searchParams;
  const jar = await cookies();
  const savedLayout = jar.get(CAL_LAYOUT_COOKIE)?.value;
  const layout = isCalLayout(sp.layout) ? sp.layout : isCalLayout(savedLayout) ? savedLayout : "list";
  if (layout === "grid") {
    const saved = jar.get(CAL_VIEW_COOKIE)?.value;
    const view = isCalView(sp.view) ? sp.view : isCalView(saved) ? saved : null;
    const date = [sp.date, sp.week].find((d) => isValidDate(d as string)) as string | undefined;
    return <GridView view={view ?? "week"} viewChosen={!!view} date={date} />;
  }
  return <ListView week={[sp.week, sp.date].find((d) => isValidDate(d as string)) as string | undefined} />;
}

// Week list: visits, pending requests and time off.
async function ListView({ week }: { week?: string }) {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const tz = master.timezone;
  const now = today(tz);
  const anchor = isValidDate(week) ? week : now;
  const weekStart = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const from = toInstant(weekStart, "00:00", tz).toISOString();
  const to = toInstant(addDays(weekStart, 7), "00:00", tz).toISOString();

  const [visitsRes, requestsRes, rulesRes, blockedRes] = await Promise.all([
    supabase.from("appointments").select("*, client:clients(full_name), service:services(name)")
      .eq("master_id", master.id).gte("starts_at", from).lt("starts_at", to)
      .neq("status", "cancelled").order("starts_at"),
    supabase.from("booking_requests").select("*, client:clients(full_name)")
      .eq("master_id", master.id).eq("status", "pending")
      .gte("requested_starts_at", from).lt("requested_starts_at", to).order("requested_starts_at"),
    supabase.from("availability_rules").select("*").eq("master_id", master.id).order("start_time"),
    supabase.from("blocked_periods").select("*").eq("master_id", master.id)
      .lt("starts_at", to).gt("ends_at", from).order("starts_at"),
  ]);
  const visits = visitsRes.data ?? [];
  const requests = requestsRes.data ?? [];
  const rules = rulesRes.data ?? [];
  const blocked = blockedRes.data ?? [];

  return (
    <>
      <PageHeader
        title={t.calendar.title}
        action={
          <Link href={`/m/calendar/new?date=${anchor < now ? now : anchor}`} className={buttonVariants({ size: "sm" })}>
            <Plus /> {t.calendar.newVisit}
          </Link>
        }
        subtitle={
          <div className="flex items-center gap-1">
            <Link href={`/m/calendar?layout=list&week=${addDays(weekStart, -7)}`} className="rounded-full p-1.5 hover:bg-muted" aria-label={t.calendar.prevWeek}>
              <ChevronLeft className="size-5" />
            </Link>
            <span className="flex-1 text-center font-medium text-foreground">
              {t.calendar.week(fmtDate(days[0], locale, { day: "numeric", month: "short" }), fmtDate(days[6], locale, { day: "numeric", month: "short", year: "numeric" }))}
            </span>
            {now < weekStart || now > days[6] ? (
              <Link href="/m/calendar?layout=list" className="rounded-full px-2 py-1 text-xs text-primary hover:bg-muted">{t.calendar.thisWeek}</Link>
            ) : null}
            <Link href={`/m/calendar?layout=list&week=${addDays(weekStart, 7)}`} className="rounded-full p-1.5 hover:bg-muted" aria-label={t.calendar.nextWeek}>
              <ChevronRight className="size-5" />
            </Link>
          </div>
        }
      />

      <RememberCalendar layout="list" />
      <div className="mb-4 -mt-1">
        <LayoutSwitch current="list" date={anchor} />
      </div>

      <div className="grid gap-5">
        {days.map((day) => {
          const wd = isoWeekday(day);
          const dayRules = rules.filter(
            (r) => r.weekday === wd && (!r.valid_from || r.valid_from <= day) && (!r.valid_to || r.valid_to >= day),
          );
          const items = [
            ...visits.filter((a) => localDate(a.starts_at, tz) === day).map((a) => ({ kind: "visit" as const, at: a.starts_at, a })),
            ...requests.filter((r) => localDate(r.requested_starts_at, tz) === day).map((r) => ({ kind: "request" as const, at: r.requested_starts_at, r })),
            ...blocked.filter((b) => localDate(b.starts_at, tz) <= day && localDate(new Date(new Date(b.ends_at).getTime() - 1), tz) >= day)
              .map((b) => ({ kind: "blocked" as const, at: b.starts_at, b })),
          ].sort((x, y) => x.at.localeCompare(y.at));
          const isToday = day === now;

          return (
            <section key={day} id={day} className={cn(day < now && "opacity-60")}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className={cn("font-semibold", isToday && "text-primary")}>
                  {fmtDate(day, locale, { weekday: "long", day: "numeric", month: "short" })}
                  {isToday ? ` · ${t.common.today}` : ""}
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {dayRules.length ? dayRules.map((r) => `${hhmm(r.start_time)}–${hhmm(r.end_time)}`).join(", ") : t.settings.dayOffAll}
                </span>
              </div>
              <div className="grid gap-2">
                {items.length === 0 ? (
                  <Link href={`/m/calendar/new?date=${day}`} className="rounded-2xl border border-dashed border-border p-3 text-center text-sm text-muted-foreground hover:bg-muted/50">
                    {t.calendar.nothing}
                  </Link>
                ) : (
                  items.map((item) =>
                    item.kind === "visit" ? (
                      <AppointmentRow key={item.a.id} href={`/m/appointments/${item.a.id}`} startsAt={item.a.starts_at} endsAt={item.a.ends_at} tz={tz}
                        title={visitTitle(item.a, t)} subtitle={item.a.service?.name} zone={item.a.zone} status={item.a.status} />
                    ) : item.kind === "request" ? (
                      <Link key={item.r.id} href="/m/requests" className="flex items-center gap-3 rounded-2xl border border-dashed border-amber-400 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30">
                        <div className="w-24 shrink-0 font-medium tabular-nums">{fmtTimeRange(item.r.requested_starts_at, item.r.requested_ends_at, tz, locale)}</div>
                        <div className="min-w-0 flex-1 truncate font-medium">{item.r.client?.full_name}</div>
                        <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                          {item.r.kind === "change" ? t.calendar.moveRequest : t.calendar.request}
                        </span>
                      </Link>
                    ) : (
                      <div key={item.b.id} className="flex items-center gap-3 rounded-2xl bg-muted p-3 text-sm text-muted-foreground">
                        <div className="w-24 shrink-0 tabular-nums">{fmtTimeRange(item.b.starts_at, item.b.ends_at, tz, locale)}</div>
                        <div className="flex-1 truncate">{item.b.reason || t.calendar.timeOff}</div>
                      </div>
                    ),
                  )
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
