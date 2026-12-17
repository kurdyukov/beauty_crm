import Link from "next/link";
import { BellOff } from "lucide-react";
import { getI18n } from "@/lib/i18n/server";
import { reminderStatusText, type Reminder } from "@/lib/reminders";
import { ZONE_DOT } from "@/lib/zone-colors";
import { cn } from "@/lib/utils";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dismissReminder } from "@/app/m/actions";

/** Due and overdue corrections and refreshes, each with a one-tap "Book". */
export async function ReminderList({ reminders, names, bookHref, tz, today }: {
  reminders: Reminder[];
  names: Record<string, string>;
  bookHref: (r: Reminder) => string;
  tz: string;
  today: string;
}) {
  const { t, locale } = await getI18n();
  return (
    <Card className="divide-y divide-border">
      {reminders.map((r) => (
        <div key={`${r.recordId}-${r.kind}`} className="flex items-center gap-3 p-3 text-sm">
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", ZONE_DOT[r.zone])} />
          <Link href={`/m/clients/${r.clientId}`} className="min-w-0 flex-1">
            <div className="truncate font-medium">{names[r.clientId] ?? ""}</div>
            <div className="truncate text-xs text-muted-foreground">{t.reminders.what(r.kind, t.zone[r.zone])}</div>
            <div className={cn("text-xs font-medium", r.status === "overdue" ? "text-primary" : "text-amber-700 dark:text-amber-300")}>
              {reminderStatusText(r, t, locale, tz, today)}
            </div>
          </Link>
          <Link href={bookHref(r)} className={buttonVariants({ size: "sm" })}>{t.reminders.book}</Link>
          <ActionForm action={dismissReminder} className="gap-0">
            <input type="hidden" name="record_id" value={r.recordId} />
            <input type="hidden" name="kind" value={r.kind} />
            <SubmitButton variant="ghost" size="sm" className="size-8 p-0 text-muted-foreground" aria-label={t.reminders.dismiss}>
              <BellOff className="size-4" />
            </SubmitButton>
          </ActionForm>
        </div>
      ))}
    </Card>
  );
}
