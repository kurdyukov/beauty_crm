"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireClient, requireUser } from "@/lib/auth";
import { friendlyError, isSlotGone } from "@/lib/errors";
import { getI18n } from "@/lib/i18n/server";
import { isValidDate } from "@/lib/time";
import type { ActionState } from "@/lib/types";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

// Booking rules (free time, notice, horizon, no double booking) are checked
// again inside the database function, in one transaction.
export async function bookSlot(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, master } = await requireClient();
  const { t } = await getI18n();
  const { data, error } = await supabase.rpc("request_booking", {
    p_master_id: master.id,
    p_service_id: str(form, "service_id"),
    p_starts_at: str(form, "starts_at"),
    p_note: str(form, "note") || undefined,
  });
  if (error) return { error: isSlotGone(error) ? t.client.slotGone : await friendlyError(error) };
  revalidatePath("/c", "layout");
  const kind = (data as { type?: string } | null)?.type === "appointment" ? "booked" : "requested";
  redirect(`/c?done=${kind}`);
}

export async function requestMove(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireClient();
  const { t } = await getI18n();
  const { error } = await supabase.rpc("request_appointment_change", {
    p_appointment_id: str(form, "appointment_id"),
    p_new_starts_at: str(form, "starts_at"),
    p_note: str(form, "note") || undefined,
  });
  if (error) return { error: isSlotGone(error) ? t.client.slotGone : await friendlyError(error) };
  revalidatePath("/c", "layout");
  redirect("/c?done=moved");
}

export async function withdrawRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireClient();
  const { error } = await supabase.rpc("withdraw_booking_request", { p_request_id: str(form, "id") });
  if (error) return { error: await friendlyError(error) };
  revalidatePath("/c", "layout");
  return { ok: (await getI18n()).t.client.withdrawn };
}

/** "Got it" on a "your master moved a visit" notice. */
export async function markNoticesRead(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireClient();
  const ids = str(form, "ids").split(",").filter(Boolean);
  if (!ids.length) return null;
  const { error } = await supabase.rpc("mark_notifications_read", { p_ids: ids });
  if (error) return { error: await friendlyError(error) };
  revalidatePath("/c", "layout");
  return null;
}

export async function updateMyName(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").update({ full_name: str(form, "full_name") }).eq("user_id", user.id);
  if (error) return { error: await friendlyError(error) };
  return { ok: (await getI18n()).t.common.saved };
}

export async function updateMyInfo(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, client } = await requireClient();
  const birth = str(form, "birth_date");
  const { error } = await supabase.rpc("update_my_client_info", {
    p_client_id: client.id,
    p_phone: str(form, "phone"),
    p_birth_date: isValidDate(birth) ? birth : (null as unknown as string),
    p_instagram: str(form, "instagram"),
  });
  if (error) return { error: await friendlyError(error) };
  revalidatePath("/c", "layout");
  return { ok: (await getI18n()).t.common.saved };
}
