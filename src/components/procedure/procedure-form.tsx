"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";
import { ZONES, type Zone } from "@/lib/types";
import { saveProcedure } from "@/app/m/actions";
import { DEFAULT_CORRECTION_WEEKS, DEFAULT_REFRESH_MONTHS } from "@/lib/reminders";

export type PigmentInput = { brand: string; color: string; batch: string; mix: string };
export type ProcedureInput = {
  id?: string;
  clientId: string;
  appointmentId?: string | null;
  performedOn: string;
  zone: Zone;
  technique?: string | null;
  needle?: string | null;
  voltage?: string | null;
  notes?: string | null;
  pigments: PigmentInput[];
  /** Reminder windows; null = no reminder. */
  correctionWeeks: [number, number] | null;
  refreshMonths: [number, number] | null;
};

const EMPTY: PigmentInput = { brand: "", color: "", batch: "", mix: "" };

/** One procedure: zone, technique, pigments with colours, needle, voltage and notes. */
export function ProcedureForm({ value, back }: { value: ProcedureInput; back: string }) {
  const { t } = useI18n();
  // Keys keep inputs stable when a row in the middle is removed.
  const [rows, setRows] = useState(() =>
    (value.pigments.length ? value.pigments : [EMPTY]).map((p, i) => ({ ...p, key: i })),
  );
  const [next, setNext] = useState(rows.length);
  const [remindCorrection, setRemindCorrection] = useState(!!value.correctionWeeks);
  const [remindRefresh, setRemindRefresh] = useState(!!value.refreshMonths);

  return (
    <ActionForm action={saveProcedure}>
      {value.id ? <input type="hidden" name="id" value={value.id} /> : null}
      <input type="hidden" name="client_id" value={value.clientId} />
      {value.appointmentId ? <input type="hidden" name="appointment_id" value={value.appointmentId} /> : null}
      <input type="hidden" name="back" value={back} />

      <div className="grid grid-cols-2 gap-3">
        <Field label={t.procedure.zone} htmlFor="zone">
          <NativeSelect id="zone" name="zone" defaultValue={value.zone}>
            {ZONES.map((z) => <option key={z} value={z}>{t.zone[z]}</option>)}
          </NativeSelect>
        </Field>
        <Field label={t.procedure.date} htmlFor="performed_on">
          <Input id="performed_on" name="performed_on" type="date" defaultValue={value.performedOn} required />
        </Field>
      </div>
      <Field label={`${t.procedure.technique} (${t.common.optional})`} htmlFor="technique">
        <Input id="technique" name="technique" defaultValue={value.technique ?? ""} placeholder={t.procedure.techniquePlaceholder} maxLength={200} />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">{t.procedure.pigments}</legend>
        {rows.map((row, i) => (
          <div key={row.key} className="grid gap-2 rounded-xl bg-muted/60 p-2.5">
            <div className="grid grid-cols-2 gap-2">
              <Input name="pigment_brand" defaultValue={row.brand} placeholder={t.procedure.brand} aria-label={t.procedure.brand} maxLength={120} />
              <Input name="pigment_color" defaultValue={row.color} placeholder={t.procedure.color} aria-label={t.procedure.color} maxLength={120} />
            </div>
            <div className="flex gap-2">
              <Input name="pigment_batch" defaultValue={row.batch} placeholder={t.procedure.batch} aria-label={t.procedure.batch} maxLength={120} className="min-w-0 flex-1" />
              <Input name="pigment_mix" defaultValue={row.mix} placeholder={t.procedure.mix} aria-label={t.procedure.mix} maxLength={50} className="w-28" />
              {rows.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-muted"
                  aria-label={t.procedure.removePigment}
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setRows([...rows, { ...EMPTY, key: next }]);
            setNext(next + 1);
          }}
          className="inline-flex items-center gap-1 justify-self-start text-sm font-medium text-primary"
        >
          <Plus className="size-4" /> {t.procedure.addPigment}
        </button>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t.procedure.needle} htmlFor="needle">
          <Input id="needle" name="needle" defaultValue={value.needle ?? ""} placeholder={t.procedure.needlePlaceholder} maxLength={200} />
        </Field>
        <Field label={t.procedure.voltage} htmlFor="voltage">
          <Input id="voltage" name="voltage" defaultValue={value.voltage ?? ""} placeholder={t.procedure.voltagePlaceholder} inputMode="decimal" maxLength={50} />
        </Field>
      </div>
      <Field label={`${t.procedure.notes} (${t.common.optional})`} htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={value.notes ?? ""} placeholder={t.procedure.notesPlaceholder} />
      </Field>
      <fieldset className="grid gap-3 rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-medium">{t.reminders.title}</legend>
        <ReminderRow
          label={t.reminders.remindCorrection}
          on={remindCorrection}
          onToggle={setRemindCorrection}
          name="correction"
          unit={t.reminders.weeksAfter}
          range={value.correctionWeeks ?? DEFAULT_CORRECTION_WEEKS}
          max={52}
        />
        <ReminderRow
          label={t.reminders.remindRefresh}
          on={remindRefresh}
          onToggle={setRemindRefresh}
          name="refresh"
          unit={t.reminders.monthsAfter}
          range={value.refreshMonths ?? DEFAULT_REFRESH_MONTHS}
          max={60}
        />
        <p className="text-xs text-muted-foreground">{t.reminders.hint}</p>
      </fieldset>
      <SubmitButton size="lg">{t.procedure.save}</SubmitButton>
    </ActionForm>
  );
}

/** "Remind me about the correction  [4]–[8] weeks after" with a switch. */
function ReminderRow({ label, on, onToggle, name, unit, range, max }: {
  label: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  name: "correction" | "refresh";
  unit: string;
  range: [number, number];
  max: number;
}) {
  const field = name === "correction" ? "correction_weeks" : "refresh_months";
  return (
    <div className="grid gap-2">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name={`remind_${name}`} checked={on} onChange={(e) => onToggle(e.target.checked)} className="size-5 accent-[var(--primary)]" />
        {label}
      </label>
      {on ? (
        <div className="flex items-center gap-2 pl-7 text-sm text-muted-foreground">
          <Input name={`${field}_min`} type="number" min={1} max={max} defaultValue={range[0]} className="w-16" aria-label={`${label}: min`} />
          –
          <Input name={`${field}_max`} type="number" min={1} max={max} defaultValue={range[1]} className="w-16" aria-label={`${label}: max`} />
          <span>{unit}</span>
        </div>
      ) : null}
    </div>
  );
}
