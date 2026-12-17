import { Trash2 } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { addDays, fmtDate, localDate, today, toInstant } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { addTimeOff, removeTimeOff } from "../../actions";

export default async function TimeOffPage() {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const s = t.settings;
  const tz = master.timezone;
  const { data: blocked } = await supabase.from("blocked_periods").select("*").eq("master_id", master.id)
    .gte("ends_at", toInstant(today(tz), "00:00", tz).toISOString()).order("starts_at");
  const day = (d: string) => fmtDate(d, locale, { weekday: "short", day: "numeric", month: "short" });

  return (
    <>
      <PageHeader title={s.timeOff} backHref="/m/settings" subtitle={s.timeOffHint} />
      {blocked?.length ? (
        <Card className="divide-y divide-border">
          {blocked.map((b) => {
            const from = localDate(b.starts_at, tz);
            const to = addDays(localDate(b.ends_at, tz), -1);
            return (
              <div key={b.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="flex-1">
                  <div className="font-medium">{from >= to ? day(from) : `${day(from)} – ${day(to)}`}</div>
                  {b.reason ? <div className="text-xs text-muted-foreground">{b.reason}</div> : null}
                </div>
                <ActionForm action={removeTimeOff} className="block">
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label={s.remove}>
                    <Trash2 className="size-4" />
                  </button>
                </ActionForm>
              </div>
            );
          })}
        </Card>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{s.noTimeOff}</p>
      )}

      <h2 className="mt-6 mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{s.addTimeOff}</h2>
      <Card className="p-4">
        <ActionForm action={addTimeOff} resetOnSuccess className="gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={s.timeOffFrom} htmlFor="from"><Input id="from" name="from" type="date" defaultValue={today(tz)} required /></Field>
            <Field label={s.timeOffTo} htmlFor="to"><Input id="to" name="to" type="date" defaultValue={today(tz)} required /></Field>
          </div>
          <Input name="reason" placeholder={s.timeOffReason} />
          <SubmitButton variant="secondary">{s.addTimeOff}</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
