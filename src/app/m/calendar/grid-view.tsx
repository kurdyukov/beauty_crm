import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { addDays, fmtTimeRange, isoWeekday, localDate, nowMs, today, toInstant } from "@/lib/time";
import { minutesOfDay, viewDays, type CalEvent, type CalView } from "@/lib/calendar";
import { visitTitle } from "@/lib/visit";
import { CalendarGrid } from "@/components/calendar/calendar-grid";

/** The time-grid layout: loads what the chosen view shows and hands it to the grid. */
export async function GridView({ view, viewChosen, date }: { view: CalView; viewChosen: boolean; date?: string }) {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const tz = master.timezone;
  const now = today(tz);
  const anchor = date ?? now;
  const days = viewDays(view, anchor);
  const first = days[0];
  const last = days[days.length - 1];
  const from = toInstant(first, "00:00", tz).toISOString();
  const to = toInstant(addDays(last, 1), "00:00", tz).toISOString();

  const [visitsRes, requestsRes, rulesRes, blockedRes] = await Promise.all([
    supabase.from("appointments").select("*, client:clients(full_name), service:services(name)")
      .eq("master_id", master.id).gte("starts_at", from).lt("starts_at", to)
      .neq("status", "cancelled").order("starts_at"),
    supabase.from("booking_requests").select("*, client:clients(full_name), service:services(name)")
      .eq("master_id", master.id).eq("status", "pending")
      .gte("requested_starts_at", from).lt("requested_starts_at", to).order("requested_starts_at"),
    supabase.from("availability_rules").select("*").eq("master_id", master.id).order("start_time"),
    supabase.from("blocked_periods").select("*").eq("master_id", master.id)
      .lt("starts_at", to).gt("ends_at", from).order("starts_at"),
  ]);

  const nowAt = nowMs();
  const events: CalEvent[] = [];

  // A timed item on its local day; one that runs past midnight is cut there.
  const span = (startsAt: string, endsAt: string) => {
    const day = localDate(startsAt, tz);
    const start = minutesOfDay(startsAt, tz);
    const sameDay = localDate(endsAt, tz) === day;
    return { day, start, end: sameDay ? Math.max(minutesOfDay(endsAt, tz), start + 5) : 24 * 60 };
  };
  for (const a of visitsRes.data ?? []) {
    events.push({
      key: `a-${a.id}`,
      id: a.id,
      kind: "visit",
      ...span(a.starts_at, a.ends_at),
      title: visitTitle(a, t),
      subtitle: a.service?.name,
      zone: a.zone,
      time: fmtTimeRange(a.starts_at, a.ends_at, tz, locale),
      status: a.status,
      movable: a.status === "confirmed" && Date.parse(a.starts_at) > nowAt,
      href: `/m/appointments/${a.id}`,
    });
  }
  for (const r of requestsRes.data ?? []) {
    events.push({
      key: `r-${r.id}`,
      id: r.id,
      kind: "request",
      ...span(r.requested_starts_at, r.requested_ends_at),
      title: r.client?.full_name ?? "",
      subtitle: r.service?.name,
      time: fmtTimeRange(r.requested_starts_at, r.requested_ends_at, tz, locale),
      requestKind: r.kind,
      href: "/m/requests",
    });
  }
  // Time off can cover several days: one piece per day, whole days go to the all-day row.
  for (const b of blockedRes.data ?? []) {
    const bs = Date.parse(b.starts_at);
    const be = Date.parse(b.ends_at);
    for (const d of days) {
      const ds = toInstant(d, "00:00", tz).getTime();
      const de = toInstant(addDays(d, 1), "00:00", tz).getTime();
      if (be <= ds || bs >= de) continue;
      const start = bs <= ds ? 0 : minutesOfDay(b.starts_at, tz);
      const end = be >= de ? 24 * 60 : minutesOfDay(b.ends_at, tz);
      events.push({
        key: `b-${b.id}-${d}`,
        id: b.id,
        kind: "blocked",
        day: d,
        start,
        end,
        allDay: start === 0 && end >= 24 * 60 - 1,
        title: b.reason || t.calendar.timeOff,
        time: fmtTimeRange(b.starts_at, b.ends_at, tz, locale),
        href: "/m/settings/time-off",
      });
    }
  }

  // Working hours per visible day, to shade the time outside them.
  const rules = rulesRes.data ?? [];
  const hours: Record<string, [number, number][]> = {};
  for (const d of days) {
    const wd = isoWeekday(d);
    hours[d] = rules
      .filter((r) => r.weekday === wd && (!r.valid_from || r.valid_from <= d) && (!r.valid_to || r.valid_to >= d))
      .map((r) => [toMin(r.start_time), toMin(r.end_time)]);
  }

  return (
    <CalendarGrid
      view={view}
      viewChosen={viewChosen}
      anchor={anchor}
      days={days}
      today={now}
      tz={tz}
      events={events.filter((e) => days.includes(e.day))}
      hours={hours}
      defaultMinutes={60}
    />
  );
}

const toMin = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};
