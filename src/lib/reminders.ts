import type { Database } from "@/lib/supabase/database.types";
import type { Locale } from "@/lib/i18n";
import type { Messages } from "@/lib/i18n/en";
import { fmtDate, fmtDayOfInstant } from "@/lib/time";
import type { Zone } from "@/lib/types";

type Row = Database["public"]["Views"]["procedure_reminders"]["Row"];
export type ReminderStatus = "done" | "booked" | "upcoming" | "due" | "overdue";
export type ReminderKind = "correction" | "refresh";

/** A correction or refresh reminder of one procedure record (see the procedure_reminders view). */
export type Reminder = {
  recordId: string;
  clientId: string;
  zone: Zone;
  kind: ReminderKind;
  dueFrom: string;
  dueTo: string;
  visitId: string | null;
  visitStartsAt: string | null;
  status: ReminderStatus;
};

/** Default reminder windows when a service does not set its own. */
export const DEFAULT_CORRECTION_WEEKS: [number, number] = [4, 8];
export const DEFAULT_REFRESH_MONTHS: [number, number] = [12, 18];

export function toReminder(r: Row): Reminder {
  return {
    recordId: r.record_id!,
    clientId: r.client_id!,
    zone: r.zone!,
    kind: r.kind as ReminderKind,
    dueFrom: r.due_from!,
    dueTo: r.due_to!,
    visitId: r.visit_id,
    visitStartsAt: r.visit_starts_at,
    status: r.status as ReminderStatus,
  };
}

/** Whole days from a to b ("YYYY-MM-DD"). */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** "до 14 січ.", "прострочено на 5 днів", "записано на пн, 2 лют." … */
export function reminderStatusText(r: Reminder, t: Messages, locale: Locale, tz: string, today: string): string {
  const d = (date: string) => fmtDate(date, locale, { day: "numeric", month: "short" });
  const dy = (date: string) => fmtDate(date, locale, { month: "short", year: "numeric" });
  switch (r.status) {
    case "done":
      return t.reminders.done;
    case "booked":
      return t.reminders.booked(r.visitStartsAt ? fmtDayOfInstant(r.visitStartsAt, tz, locale) : "");
    case "upcoming":
      return t.reminders.upcoming(dy(r.dueFrom), dy(r.dueTo));
    case "due":
      return t.reminders.dueBy(d(r.dueTo));
    case "overdue":
      return t.reminders.overdue(daysBetween(r.dueTo, today));
  }
}
