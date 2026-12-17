import Link from "next/link";
import { BellRing, ChevronRight } from "lucide-react";
import { reminderStatusText, type Reminder, type ReminderStatus } from "@/lib/reminders";
import { getI18n } from "@/lib/i18n/server";
import { fmtDate } from "@/lib/time";
import { ZONE_DOT } from "@/lib/zone-colors";
import { cn } from "@/lib/utils";
import type { ProcedurePigment, ProcedureRecord } from "@/lib/types";

export const REMINDER_TONE: Record<ReminderStatus, string> = {
  done: "bg-muted text-muted-foreground",
  booked: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  upcoming: "bg-muted text-foreground",
  due: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  overdue: "bg-primary/10 text-primary",
};

type RecordWithPigments = ProcedureRecord & { pigments: ProcedurePigment[] };

/** One recorded procedure: zone and date, then pigments, needle and voltage at a glance. */
export async function ProcedureCard({ record, reminders = [], tz, today }: {
  record: RecordWithPigments;
  /** This record's reminders, from the procedure_reminders view. */
  reminders?: Reminder[];
  tz: string;
  today: string;
}) {
  const { t, locale } = await getI18n();
  const pigments = [...record.pigments].sort((a, b) => a.position - b.position);
  const facts = [
    record.needle ? `${t.procedure.needle}: ${record.needle}` : null,
    record.voltage ? `${t.procedure.voltage}: ${record.voltage}` : null,
  ].filter(Boolean);
  return (
    <Link href={`/m/procedures/${record.id}`} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3 text-sm hover:bg-muted/50">
      <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", ZONE_DOT[record.zone])} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{t.zone[record.zone]}{record.technique ? ` · ${record.technique}` : ""}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{fmtDate(record.performed_on, locale, { day: "numeric", month: "short", year: "numeric" })}</span>
        </div>
        {pigments.map((p) => (
          <div key={p.id} className="truncate text-muted-foreground">
            {[p.brand, p.color_name].filter(Boolean).join(" · ")}
            {p.mix_ratio ? ` (${p.mix_ratio})` : ""}
            {p.batch_number ? <span className="text-xs"> #{p.batch_number}</span> : null}
          </div>
        ))}
        {facts.length ? <div className="text-xs text-muted-foreground">{facts.join(" · ")}</div> : null}
        {record.notes ? <div className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs">{record.notes}</div> : null}
        {reminders.length ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {reminders.map((r) => (
              <span key={r.kind} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", REMINDER_TONE[r.status])}>
                <BellRing className="size-3" aria-hidden />
                {t.reminders[r.kind]}: {reminderStatusText(r, t, locale, tz, today)}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
