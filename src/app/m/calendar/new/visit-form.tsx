"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";
import type { ServiceKind, Zone } from "@/lib/types";
import { createAppointment } from "../../actions";

type ServiceOption = { id: string; name: string; zone: Zone; kind: ServiceKind; duration_minutes: number; price: number; deposit_amount: number };
type PastVisit = { id: string; client_id: string | null; zone: Zone | null; label: string };

/** New visit: client (optional; a name instead for someone not in the list), service (fills length, price and deposit), time, and for a correction the visit it corrects. */
export function VisitForm({
  clients,
  services,
  pastVisits,
  date,
  clientId,
  serviceId: initialServiceId,
  time,
  minutes: initialMinutes,
  currency,
}: {
  clients: { id: string; full_name: string }[];
  services: ServiceOption[];
  pastVisits: PastVisit[];
  date: string;
  clientId?: string;
  serviceId?: string;
  time?: string;
  minutes?: number;
  currency: string;
}) {
  const { t } = useI18n();
  const [client, setClient] = useState(clientId ?? "");
  const [serviceId, setServiceId] = useState(services.some((s) => s.id === initialServiceId) ? initialServiceId! : "");
  const service = services.find((s) => s.id === serviceId);
  const [minutes, setMinutes] = useState(initialMinutes ?? service?.duration_minutes ?? 60);
  const needsLink = service && (service.kind === "correction" || service.kind === "refresh");
  const linkable = client ? pastVisits.filter((v) => v.client_id === client && (!service || v.zone === service.zone)) : [];

  return (
    <ActionForm action={createAppointment}>
      <Field label={t.appointment.client} htmlFor="client_id">
        <NativeSelect id="client_id" name="client_id" value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">{t.appointment.noClient}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
        </NativeSelect>
      </Field>
      <Link href="/m/clients/new" className="-mt-2 text-sm text-primary">+ {t.clients.add}</Link>
      {client ? null : (
        <Field label={`${t.appointment.guestName} (${t.common.optional})`} htmlFor="guest_name" hint={t.appointment.guestNameHint}>
          <Input id="guest_name" name="guest_name" maxLength={120} />
        </Field>
      )}
      <Field label={t.appointment.service} htmlFor="service_id">
        <NativeSelect
          id="service_id"
          name="service_id"
          value={serviceId}
          onChange={(e) => {
            setServiceId(e.target.value);
            const s = services.find((x) => x.id === e.target.value);
            if (s) setMinutes(s.duration_minutes);
          }}
        >
          <option value="">{t.appointment.noService}</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>{s.name} · {t.services.perVisit(s.duration_minutes)}</option>
          ))}
        </NativeSelect>
      </Field>
      {needsLink && linkable.length ? (
        <Field label={t.appointment.correctionOf} htmlFor="corrects_appointment_id">
          <NativeSelect id="corrects_appointment_id" name="corrects_appointment_id" defaultValue={linkable[0].id}>
            <option value="">{t.appointment.correctionOfNone}</option>
            {linkable.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </NativeSelect>
        </Field>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.appointment.date} htmlFor="date">
          <Input id="date" name="date" type="date" defaultValue={date} required />
        </Field>
        <Field label={t.appointment.time} htmlFor="time">
          <Input id="time" name="time" type="time" step={900} defaultValue={time ?? "10:00"} required />
        </Field>
      </div>
      <Field label={t.appointment.duration} htmlFor="minutes" hint={service ? t.appointment.durationHint : undefined}>
        <Input id="minutes" name="minutes" type="number" min={10} max={600} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`${t.appointment.price}, ${currency}`} htmlFor="price" hint={service ? t.appointment.priceHint : undefined}>
          <Input id="price" name="price" inputMode="decimal" placeholder={service ? String(service.price) : ""} />
        </Field>
        <Field label={`${t.appointment.deposit}, ${currency}`} htmlFor="deposit_amount">
          <Input id="deposit_amount" name="deposit_amount" inputMode="decimal" placeholder={service ? String(service.deposit_amount) : "0"} />
        </Field>
      </div>
      <Field label={`${t.appointment.location} (${t.common.optional})`} htmlFor="location">
        <Input id="location" name="location" />
      </Field>
      <Field label={`${t.appointment.notes} (${t.common.optional})`} htmlFor="notes" hint={t.appointment.notesHint}>
        <Textarea id="notes" name="notes" />
      </Field>
      <SubmitButton size="lg">{t.appointment.create}</SubmitButton>
    </ActionForm>
  );
}
