import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { NumberField } from "../settings-ui";
import { updateBookingRules } from "../../actions";

export default async function BookingRulesPage() {
  const { master } = await requireMaster();
  const { t } = await getI18n();
  const s = t.settings;
  return (
    <>
      <PageHeader title={s.booking} backHref="/m/settings" subtitle={s.bookingHint} />
      <ActionForm action={updateBookingRules}>
        <Card className="grid gap-3 p-4">
          <div className="text-sm font-medium">{s.bookingMode}</div>
          {(["manual", "automatic"] as const).map((mode) => (
            <label key={mode} className="flex items-center gap-3 text-sm">
              <input type="radio" name="booking_mode" value={mode} defaultChecked={master.booking_mode === mode} className="size-5 accent-[var(--primary)]" />
              {mode === "manual" ? s.modeManual : s.modeAuto}
            </label>
          ))}
        </Card>
        <Card className="grid gap-4 p-4">
          <NumberField label={s.holdHours} name="request_hold_hours" value={master.request_hold_hours} min={1} max={168} />
          <NumberField label={s.minNotice} name="min_notice_hours" value={master.min_booking_notice_minutes / 60} min={0} max={336} step={0.5} />
          <NumberField label={s.horizon} name="max_booking_horizon_days" value={master.max_booking_horizon_days} min={1} max={365} />
          <NumberField label={s.buffer} name="buffer_minutes" value={master.buffer_minutes} min={0} max={240} step={5} />
          <NumberField label={s.slotInterval} name="slot_interval_minutes" value={master.slot_interval_minutes} min={5} max={240} step={5} />
        </Card>
        <Card className="grid gap-2 p-4">
          <NumberField label={s.lateCancel} name="late_cancel_hours" value={master.late_cancel_hours} min={0} max={336} />
          <p className="text-xs text-muted-foreground">{s.lateCancelHint}</p>
        </Card>
        <SubmitButton>{t.common.save}</SubmitButton>
      </ActionForm>
    </>
  );
}
