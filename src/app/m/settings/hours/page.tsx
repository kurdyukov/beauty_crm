import { Trash2 } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { hhmm } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addHours, removeHours } from "../../actions";

export default async function WorkingHoursPage() {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const s = t.settings;
  const { data: rules } = await supabase.from("availability_rules").select("*")
    .eq("master_id", master.id).order("weekday").order("start_time");

  return (
    <>
      <PageHeader title={s.hours} backHref="/m/settings" subtitle={s.hoursHint} />
      <Card className="divide-y divide-border">
        {s.weekday.map((name, i) => {
          const weekday = i + 1;
          const dayRules = (rules ?? []).filter((r) => r.weekday === weekday);
          return (
            <div key={weekday} className="flex items-start gap-3 p-3">
              <div className="w-12 pt-1.5 text-sm font-medium">{name}</div>
              <div className="flex flex-1 flex-wrap gap-2">
                {dayRules.length ? dayRules.map((r) => (
                  <ActionForm key={r.id} action={removeHours} className="block">
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary tabular-nums" aria-label={s.remove}>
                      {hhmm(r.start_time)}–{hhmm(r.end_time)} <Trash2 className="size-3.5 opacity-60" />
                    </button>
                  </ActionForm>
                )) : <span className="pt-1.5 text-sm text-muted-foreground">{s.dayOffAll}</span>}
              </div>
            </div>
          );
        })}
      </Card>

      <h2 className="mt-6 mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{s.addHours}</h2>
      <Card className="p-4">
        <ActionForm action={addHours} className="gap-3">
          <div className="grid grid-cols-7 gap-1">
            {s.weekday.map((name, i) => (
              <label key={name} className="flex flex-col items-center gap-1 rounded-xl border border-border py-2 text-xs has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                {name}
                <input type="checkbox" name="weekday" value={i + 1} defaultChecked={i < 5} className="size-4 accent-[var(--primary)]" />
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input name="start_time" type="time" step={900} defaultValue="09:00" aria-label={s.from} required />
            <Input name="end_time" type="time" step={900} defaultValue="18:00" aria-label={s.to} required />
          </div>
          <SubmitButton variant="secondary">{s.addHours}</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
