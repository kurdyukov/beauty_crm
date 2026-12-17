import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { getI18n } from "@/lib/i18n/server";
import { SERVICE_KINDS, ZONES, type Service } from "@/lib/types";
import { saveService } from "../../actions";

/** New or edit service. Correction and refresh windows matter for primary procedures. */
export async function ServiceForm({ service, currency }: { service?: Service; currency: string }) {
  const { t } = await getI18n();
  const s = t.services;
  const opt = (l: string) => `${l} (${t.common.optional})`;
  const isNew = !service;
  return (
    <ActionForm action={saveService}>
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <Field label={s.name} htmlFor="name"><Input id="name" name="name" defaultValue={service?.name} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={s.zone} htmlFor="zone">
          <NativeSelect id="zone" name="zone" defaultValue={service?.zone ?? "brows"}>
            {ZONES.map((z) => <option key={z} value={z}>{t.zone[z]}</option>)}
          </NativeSelect>
        </Field>
        <Field label={s.kind} htmlFor="kind">
          <NativeSelect id="kind" name="kind" defaultValue={service?.kind ?? "primary"}>
            {SERVICE_KINDS.map((k) => <option key={k} value={k}>{t.kind[k]}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label={s.duration} htmlFor="duration_minutes">
          <Input id="duration_minutes" name="duration_minutes" type="number" min={10} max={600} step={5} defaultValue={service?.duration_minutes ?? 150} required />
        </Field>
        <Field label={`${s.price}, ${currency}`} htmlFor="price">
          <Input id="price" name="price" inputMode="decimal" defaultValue={service?.price ?? ""} required />
        </Field>
        <Field label={`${s.deposit}, ${currency}`} htmlFor="deposit_amount">
          <Input id="deposit_amount" name="deposit_amount" inputMode="decimal" defaultValue={service?.deposit_amount ?? 0} />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{s.depositHint}</p>

      <Card className="grid gap-4 p-4">
        <Field label={s.correctionWindow} hint={s.correctionWindowHint}>
          <div className="grid grid-cols-2 gap-3">
            <Input name="correction_weeks_min" type="number" min={1} max={26} placeholder={s.from} aria-label={`${s.correctionWindow} ${s.from}`}
              defaultValue={service ? (service.correction_weeks_min ?? "") : 4} />
            <Input name="correction_weeks_max" type="number" min={1} max={26} placeholder={s.to} aria-label={`${s.correctionWindow} ${s.to}`}
              defaultValue={service ? (service.correction_weeks_max ?? "") : 8} />
          </div>
        </Field>
        <Field label={`${s.correctionPrice}, ${currency}`} htmlFor="correction_price" hint={s.correctionPriceHint}>
          <Input id="correction_price" name="correction_price" inputMode="decimal" defaultValue={service ? (service.correction_price ?? "") : 0} />
        </Field>
        <Field label={s.refreshWindow} hint={s.refreshWindowHint}>
          <div className="grid grid-cols-2 gap-3">
            <Input name="refresh_months_min" type="number" min={1} max={60} placeholder={s.from} aria-label={`${s.refreshWindow} ${s.from}`}
              defaultValue={service ? (service.refresh_months_min ?? "") : 12} />
            <Input name="refresh_months_max" type="number" min={1} max={60} placeholder={s.to} aria-label={`${s.refreshWindow} ${s.to}`}
              defaultValue={service ? (service.refresh_months_max ?? "") : 18} />
          </div>
        </Field>
      </Card>

      <Field label={opt(s.description)} htmlFor="description">
        <Textarea id="description" name="description" defaultValue={service?.description ?? ""} />
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="online_booking" defaultChecked={isNew || service.online_booking} className="mt-0.5 size-5 accent-[var(--primary)]" />
        {s.onlineBooking}
      </label>
      <SubmitButton size="lg">{t.common.save}</SubmitButton>
    </ActionForm>
  );
}
