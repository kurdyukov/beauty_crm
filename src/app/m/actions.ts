"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { getI18n } from "@/lib/i18n/server";
import { isLocale } from "@/lib/i18n";
import type { Messages } from "@/lib/i18n/en";
import { instagramHandle } from "@/lib/instagram";
import { PHOTO_BUCKET, PHOTO_KINDS, type PhotoKind } from "@/lib/photos";
import { numberField } from "@/lib/money";
import { siteOrigin } from "@/lib/origin";
import { addDays, isValidDate, toInstant } from "@/lib/time";
import { SERVICE_KINDS, ZONES, type ActionState, type AppointmentStatus, type ServiceKind, type Zone } from "@/lib/types";

// Every action runs as the logged-in master; Row Level Security in the
// database makes sure they only touch rows of their own workspace.

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (form: FormData, key: string) => str(form, key) || null;
const int = (form: FormData, key: string) => Number.parseInt(str(form, key), 10);
const intOrNull = (form: FormData, key: string) => (str(form, key) ? int(form, key) : null);

function refresh() {
  revalidatePath("/m", "layout");
}

// ---------------------------------------------------------------- visits

export async function createAppointment(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const clientId = optional(form, "client_id");
  const date = str(form, "date");
  if (!isValidDate(date)) return { error: t.common.somethingWrong };
  const start = toInstant(date, str(form, "time"), master.timezone);
  const minutes = int(form, "minutes");
  if (!(minutes >= 10 && minutes <= 600)) return { error: t.common.somethingWrong };

  const { data, error } = await supabase
    .from("appointments")
    .insert({
      master_id: master.id,
      client_id: clientId,
      guest_name: clientId ? null : optional(form, "guest_name"),
      service_id: optional(form, "service_id"),
      corrects_appointment_id: optional(form, "corrects_appointment_id"),
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(),
      // Empty price and deposit are filled in from the service by the database.
      price: numberField(form, "price"),
      deposit_amount: numberField(form, "deposit_amount"),
      location: optional(form, "location"),
      notes: optional(form, "notes"),
    })
    .select("id")
    .single();
  if (error) return { error: await friendlyError(error) };
  refresh();
  redirect(`/m/appointments/${data.id}?ok=${encodeURIComponent(t.appointment.created)}`);
}

export async function updateAppointmentDetails(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const id = str(form, "id");
  // A visit without a client can get one (or a name) later.
  const clientId = optional(form, "client_id");
  const linkClient = form.has("client_id") ? { client_id: clientId, guest_name: clientId ? null : optional(form, "guest_name") } : {};
  const { error } = await supabase
    .from("appointments")
    .update({
      ...linkClient,
      price: numberField(form, "price"),
      deposit_amount: numberField(form, "deposit_amount"),
      location: optional(form, "location"),
      notes: optional(form, "notes"),
    })
    .eq("id", id)
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };

  const note = str(form, "private_note");
  const { error: noteError } = note
    ? await supabase
        .from("appointment_private_notes")
        .upsert({ appointment_id: id, master_id: master.id, body: note })
    : await supabase.from("appointment_private_notes").delete().eq("appointment_id", id);
  if (noteError) return { error: await friendlyError(noteError) };
  refresh();
  return { ok: t.common.saved };
}

export async function moveAppointment(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const date = str(form, "date");
  if (!isValidDate(date)) return { error: t.common.somethingWrong };
  const minutes = int(form, "minutes");
  if (!(minutes >= 10 && minutes <= 600)) return { error: t.common.somethingWrong };
  const start = toInstant(date, str(form, "time"), master.timezone);
  const { error } = await supabase
    .from("appointments")
    .update({ starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60_000).toISOString() })
    .eq("id", str(form, "id"))
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.appointment.moved };
}

export async function setAppointmentStatus(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const action = str(form, "action");
  const patch: {
    status: AppointmentStatus;
    cancelled_by?: "master" | "client" | null;
    is_late_cancellation?: boolean;
    cancellation_reason?: string | null;
  } =
    action === "completed" || action === "no_show" || action === "confirmed"
      ? { status: action, cancellation_reason: null }
      : action === "cancel_master"
        ? { status: "cancelled", cancelled_by: "master", is_late_cancellation: false, cancellation_reason: optional(form, "reason") }
        : { status: "cancelled", cancelled_by: "client", is_late_cancellation: str(form, "late") === "on", cancellation_reason: optional(form, "reason") };
  const { error } = await supabase.from("appointments").update(patch).eq("id", str(form, "id")).eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.appointment.statusSaved };
}

// ---------------------------------------------------------------- requests

export async function decideRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireMaster();
  const { t } = await getI18n();
  const args = { p_request_id: str(form, "id"), p_note: optional(form, "note") ?? undefined };
  const approve = str(form, "decision") === "approve";
  const { error } = approve
    ? await supabase.rpc("approve_booking_request", args)
    : await supabase.rpc("reject_booking_request", args);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: approve ? t.requests.approved : t.requests.rejected };
}

// ---------------------------------------------------------------- clients

/** The client card fields, or the error to show: Instagram or a name is needed. */
function clientFields(form: FormData, t: Messages) {
  const locale = str(form, "preferred_locale");
  const birth = str(form, "birth_date");
  const instagram = instagramHandle(str(form, "instagram"));
  if (instagram === "") return { error: t.clients.badInstagram };
  const fields = {
    instagram,
    first_name: optional(form, "first_name"),
    last_name: optional(form, "last_name"),
    phone: optional(form, "phone"),
    email: optional(form, "email")?.toLowerCase() ?? null,
    birth_date: isValidDate(birth) ? birth : null,
    source: optional(form, "source"),
    preferred_locale: isLocale(locale) ? locale : null,
  };
  if (!fields.instagram && !fields.first_name && !fields.last_name) return { error: t.clients.nameOrInstagram };
  return { fields };
}

export async function addClient(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { fields, error: invalid } = clientFields(form, t);
  if (!fields) return { error: invalid };
  const { data, error } = await supabase
    .from("clients")
    .insert({ master_id: master.id, ...fields })
    .select("id")
    .single();
  if (error) return { error: await friendlyError(error) };
  refresh();
  redirect(`/m/clients/${data.id}?ok=${encodeURIComponent(t.clients.created)}`);
}

export async function updateClient(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { fields, error: invalid } = clientFields(form, t);
  if (!fields) return { error: invalid };
  const { error } = await supabase
    .from("clients")
    .update(fields)
    .eq("id", str(form, "id"))
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.common.saved };
}

export async function setClientActive(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const active = str(form, "active") === "1";
  const { error } = await supabase
    .from("clients")
    .update({ status: active ? "active" : "inactive", deactivated_at: active ? null : new Date().toISOString() })
    .eq("id", str(form, "id"))
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.common.saved };
}

export async function createInvite(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireMaster();
  const { data, error } = await supabase.rpc("create_client_invite", { p_client_id: str(form, "id") });
  if (error) return { error: await friendlyError(error) };
  return { data: { url: `${await siteOrigin()}/invite/${data}` } };
}

export async function addClientNote(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const body = str(form, "body");
  if (!body) return null;
  const { error } = await supabase.from("client_notes").insert({ master_id: master.id, client_id: str(form, "client_id"), body });
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.clients.noteAdded };
}

// -------------------------------------------------------------- procedures

/** Create or update a procedure record with its pigments, then go back to where it was opened. */
export async function saveProcedure(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const id = optional(form, "id");
  const clientId = str(form, "client_id");
  const date = str(form, "performed_on");
  const zone = str(form, "zone") as Zone;
  if (!clientId || !isValidDate(date) || !ZONES.includes(zone)) return { error: t.common.somethingWrong };
  const record = {
    performed_on: date,
    zone,
    technique: optional(form, "technique"),
    needle: optional(form, "needle"),
    voltage: optional(form, "voltage"),
    notes: optional(form, "notes"),
    ...reminderWindow(form, "correction", "correction_weeks", 52),
    ...reminderWindow(form, "refresh", "refresh_months", 60),
  };

  let recordId = id;
  if (id) {
    const { error } = await supabase.from("procedure_records").update(record).eq("id", id).eq("master_id", master.id);
    if (error) return { error: await friendlyError(error) };
  } else {
    const { data, error } = await supabase
      .from("procedure_records")
      .insert({ ...record, master_id: master.id, client_id: clientId, appointment_id: optional(form, "appointment_id") })
      .select("id")
      .single();
    if (error) return { error: await friendlyError(error) };
    recordId = data.id;
  }

  // Pigment rows come as parallel lists; rows with neither pigment nor colour are skipped.
  const brands = form.getAll("pigment_brand").map((v) => String(v).trim());
  const colors = form.getAll("pigment_color").map((v) => String(v).trim());
  const batches = form.getAll("pigment_batch").map((v) => String(v).trim());
  const mixes = form.getAll("pigment_mix").map((v) => String(v).trim());
  const pigments = brands
    .map((brand, i) => ({
      master_id: master.id,
      record_id: recordId!,
      position: i,
      brand: brand || null,
      color_name: colors[i] || null,
      batch_number: batches[i] || null,
      mix_ratio: mixes[i] || null,
    }))
    .filter((p) => p.brand || p.color_name);
  const { error: delError } = await supabase.from("procedure_pigments").delete().eq("record_id", recordId!);
  if (delError) return { error: await friendlyError(delError) };
  if (pigments.length) {
    const { error } = await supabase.from("procedure_pigments").insert(pigments);
    if (error) return { error: await friendlyError(error) };
  }

  refresh();
  // A new record opens on its own page, where photos can be added right away.
  const back = !id ? `/m/procedures/${recordId}` : str(form, "back").startsWith("/m/") ? str(form, "back") : `/m/clients/${clientId}`;
  redirect(`${back}?ok=${encodeURIComponent(id ? t.common.saved : t.procedure.created)}`);
}

/** A reminder window from the form, or nulls when the switch is off. Min and max are put in order. */
function reminderWindow<F extends string>(form: FormData, name: string, field: F, max: number) {
  const on = str(form, `remind_${name}`) === "on";
  const clamp = (n: number) => Math.min(max, Math.max(1, Number.isFinite(n) ? n : 1));
  const a = clamp(int(form, `${field}_min`));
  const b = clamp(int(form, `${field}_max`));
  return {
    [`${field}_min`]: on ? Math.min(a, b) : null,
    [`${field}_max`]: on ? Math.max(a, b) : null,
  } as Record<`${F}_min` | `${F}_max`, number | null>;
}

/** Turn off one reminder of a procedure, from the Today list. */
export async function dismissReminder(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const patch = str(form, "kind") === "refresh"
    ? { refresh_months_min: null, refresh_months_max: null }
    : { correction_weeks_min: null, correction_weeks_max: null };
  const { error } = await supabase.from("procedure_records").update(patch).eq("id", str(form, "record_id")).eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.reminders.dismissed };
}

export async function deleteProcedure(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  // The photo rows go with the record; their files have to be removed here.
  const { data: photos } = await supabase.from("procedure_photos").select("storage_path, thumb_path").eq("record_id", str(form, "id"));
  if (photos?.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos.flatMap((p) => [p.storage_path, p.thumb_path]));
  const { error } = await supabase.from("procedure_records").delete().eq("id", str(form, "id")).eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  redirect(`/m/clients/${str(form, "client_id")}?ok=${encodeURIComponent(t.procedure.deleted)}`);
}

// ------------------------------------------------------------------ photos

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = ["image/webp", "image/jpeg"];

/** One photo (already shrunk on the phone) and its thumbnail, added to a procedure. */
export async function uploadPhoto(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const kind = str(form, "kind") as PhotoKind;
  const photo = form.get("photo");
  const thumb = form.get("thumb");
  if (!PHOTO_KINDS.includes(kind) || !(photo instanceof Blob) || !(thumb instanceof Blob)) return { error: t.common.somethingWrong };
  if (!PHOTO_TYPES.includes(photo.type) || !PHOTO_TYPES.includes(thumb.type)) return { error: t.photos.notImage };
  if (photo.size > MAX_PHOTO_BYTES || thumb.size > MAX_PHOTO_BYTES) return { error: t.photos.tooBig };

  const { data: record } = await supabase
    .from("procedure_records")
    .select("id, client_id, client:clients(photo_consent_at)")
    .eq("id", str(form, "record_id"))
    .eq("master_id", master.id)
    .maybeSingle();
  if (!record) return { error: t.common.somethingWrong };
  if (!record.client?.photo_consent_at) return { error: t.photos.consentNeeded };

  const ext = photo.type === "image/webp" ? "webp" : "jpg";
  const base = `${master.id}/${record.client_id}/${record.id}/${crypto.randomUUID()}`;
  const storagePath = `${base}.${ext}`;
  const thumbPath = `${base}_thumb.${thumb.type === "image/webp" ? "webp" : "jpg"}`;
  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const up1 = await bucket.upload(storagePath, photo, { contentType: photo.type, upsert: false });
  if (up1.error) return { error: t.common.somethingWrong };
  const up2 = await bucket.upload(thumbPath, thumb, { contentType: thumb.type, upsert: false });
  if (up2.error) {
    await bucket.remove([storagePath]);
    return { error: t.common.somethingWrong };
  }
  const { error } = await supabase.from("procedure_photos").insert({
    master_id: master.id,
    client_id: record.client_id,
    record_id: record.id,
    kind,
    storage_path: storagePath,
    thumb_path: thumbPath,
    width: intOrNull(form, "width"),
    height: intOrNull(form, "height"),
    bytes: photo.size,
  });
  if (error) {
    await bucket.remove([storagePath, thumbPath]);
    return { error: await friendlyError(error) };
  }
  refresh();
  return { ok: t.photos.uploaded(1) };
}

export async function deletePhoto(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { data: photo } = await supabase
    .from("procedure_photos").select("id, storage_path, thumb_path").eq("id", str(form, "id")).eq("master_id", master.id).maybeSingle();
  if (!photo) return { error: t.common.somethingWrong };
  await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path, photo.thumb_path]);
  const { error } = await supabase.from("procedure_photos").delete().eq("id", photo.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.photos.deleted };
}

/** Record (or withdraw) the client's consent to photos. */
export async function setPhotoConsent(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const { error } = await supabase
    .from("clients")
    .update({ photo_consent_at: str(form, "consent") === "on" ? new Date().toISOString() : null })
    .eq("id", str(form, "client_id"))
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.photos.consentSaved };
}

// ---------------------------------------------------------------- services

function serviceFields(form: FormData) {
  const zone = str(form, "zone") as Zone;
  const kind = str(form, "kind") as ServiceKind;
  return {
    name: str(form, "name"),
    description: optional(form, "description"),
    zone: ZONES.includes(zone) ? zone : "other",
    kind: SERVICE_KINDS.includes(kind) ? kind : "other",
    duration_minutes: int(form, "duration_minutes"),
    price: numberField(form, "price") ?? 0,
    deposit_amount: numberField(form, "deposit_amount") ?? 0,
    correction_weeks_min: intOrNull(form, "correction_weeks_min"),
    correction_weeks_max: intOrNull(form, "correction_weeks_max"),
    correction_price: numberField(form, "correction_price"),
    refresh_months_min: intOrNull(form, "refresh_months_min"),
    refresh_months_max: intOrNull(form, "refresh_months_max"),
    online_booking: str(form, "online_booking") === "on",
  };
}

export async function saveService(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const id = str(form, "id");
  const { error } = id
    ? await supabase.from("services").update(serviceFields(form)).eq("id", id).eq("master_id", master.id)
    : await supabase.from("services").insert({ master_id: master.id, ...serviceFields(form) });
  if (error) return { error: await friendlyError(error) };
  refresh();
  redirect(`/m/settings/services?ok=${encodeURIComponent(t.services.saved)}`);
}

export async function setServiceActive(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { error } = await supabase
    .from("services")
    .update({ is_active: str(form, "active") === "1" })
    .eq("id", str(form, "id"))
    .eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.common.saved };
}

// ---------------------------------------------------------------- settings

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { error } = await supabase
    .from("masters")
    .update({
      display_name: str(form, "display_name"),
      business_name: optional(form, "business_name"),
      phone: optional(form, "phone"),
      address: optional(form, "address"),
      instagram: optional(form, "instagram"),
    })
    .eq("id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.common.saved };
}

export async function updateBookingRules(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { error } = await supabase
    .from("masters")
    .update({
      booking_mode: str(form, "booking_mode") === "automatic" ? "automatic" : "manual",
      request_hold_hours: int(form, "request_hold_hours"),
      min_booking_notice_minutes: Math.round(Number(str(form, "min_notice_hours")) * 60),
      max_booking_horizon_days: int(form, "max_booking_horizon_days"),
      buffer_minutes: int(form, "buffer_minutes"),
      slot_interval_minutes: int(form, "slot_interval_minutes"),
      late_cancel_hours: int(form, "late_cancel_hours"),
    })
    .eq("id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.common.saved };
}

export async function addHours(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const days = form.getAll("weekday").map((d) => Number(d)).filter((d) => d >= 1 && d <= 7);
  if (!days.length) return null;
  const { error } = await supabase.from("availability_rules").insert(
    days.map((weekday) => ({ master_id: master.id, weekday, start_time: str(form, "start_time"), end_time: str(form, "end_time") })),
  );
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.settings.hoursAdded };
}

export async function removeHours(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { error } = await supabase.from("availability_rules").delete().eq("id", str(form, "id")).eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.settings.removed };
}

export async function addTimeOff(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const from = str(form, "from");
  const to = str(form, "to") || from;
  if (!isValidDate(from) || !isValidDate(to) || to < from) return { error: t.common.somethingWrong };
  const { error } = await supabase.from("blocked_periods").insert({
    master_id: master.id,
    starts_at: toInstant(from, "00:00", master.timezone).toISOString(),
    ends_at: toInstant(addDays(to, 1), "00:00", master.timezone).toISOString(),
    reason: optional(form, "reason"),
  });
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: t.settings.timeOffAdded };
}

export async function removeTimeOff(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireMaster();
  const { error } = await supabase.from("blocked_periods").delete().eq("id", str(form, "id")).eq("master_id", master.id);
  if (error) return { error: await friendlyError(error) };
  refresh();
  return { ok: (await getI18n()).t.settings.removed };
}
