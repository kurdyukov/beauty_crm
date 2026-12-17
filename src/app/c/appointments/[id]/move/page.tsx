import { notFound, redirect } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDateTime, isValidDate } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { SlotPicker } from "@/components/slot-picker";
import { ConfirmSlot } from "@/components/confirm-slot";
import { requestMove } from "../../../actions";

export default async function MovePage({ params, searchParams }: PageProps<"/c/appointments/[id]/move">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, master } = await requireClient();
  const { t, locale } = await getI18n();
  const { data: appointment } = await supabase.from("appointments").select("*").eq("id", id).maybeSingle();
  if (!appointment) notFound();
  if (appointment.status !== "confirmed" || new Date(appointment.starts_at) <= new Date()) redirect("/c");
  const date = isValidDate(sp.date as string) ? (sp.date as string) : undefined;
  const at = typeof sp.at === "string" ? sp.at : undefined;
  const base = `/c/appointments/${id}/move`;

  return (
    <div className={at ? "pb-64" : undefined}>
      <PageHeader title={t.client.moveTitle} backHref="/c" subtitle={t.client.moveCurrent(fmtDateTime(appointment.starts_at, master.timezone, locale))} />
      <SlotPicker supabase={supabase} master={master} baseHref={base} date={date} at={at} rescheduleAppointmentId={id} />
      {at ? (
        <ConfirmSlot
          at={at}
          tz={master.timezone}
          closeHref={`${base}${date ? `?date=${date}` : ""}`}
          hint={t.client.moveHint}
          submitLabel={t.client.sendMoveRequest}
          action={requestMove}
          hidden={{ appointment_id: id }}
        />
      ) : null}
    </div>
  );
}
