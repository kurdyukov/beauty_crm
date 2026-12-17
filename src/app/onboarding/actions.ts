"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { getI18n } from "@/lib/i18n/server";
import type { ActionState } from "@/lib/types";

export async function createWorkspace(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t, locale } = await getI18n();
  const { data: master, error } = await supabase
    .from("masters")
    .insert({
      user_id: user.id,
      display_name: String(form.get("display_name") ?? "").trim(),
      business_name: String(form.get("business_name") ?? "").trim() || null,
      default_locale: locale,
    })
    .select("id")
    .single();
  if (error) return { error: await friendlyError(error) };

  if (form.get("default_hours") === "on") {
    await supabase.from("availability_rules").insert(
      [1, 2, 3, 4, 5].map((weekday) => ({ master_id: master.id, weekday, start_time: "09:00", end_time: "18:00" })),
    );
  }

  if (form.get("sample_services") === "on") {
    // Typical Prague prices; the master edits them in Settings > Services.
    const s = t.onboarding.samples;
    const primary = { kind: "primary" as const, correction_weeks_min: 4, correction_weeks_max: 8, refresh_months_min: 12, refresh_months_max: 18 };
    await supabase.from("services").insert([
      { master_id: master.id, position: 1, name: s.brows, zone: "brows", duration_minutes: 150, price: 4500, deposit_amount: 1000, correction_price: 0, ...primary },
      { master_id: master.id, position: 2, name: s.browsCorrection, zone: "brows", kind: "correction", duration_minutes: 120, price: 2000 },
      { master_id: master.id, position: 3, name: s.lips, zone: "lips", duration_minutes: 180, price: 5000, deposit_amount: 1000, correction_price: 0, ...primary },
      { master_id: master.id, position: 4, name: s.lipsCorrection, zone: "lips", kind: "correction", duration_minutes: 120, price: 2500 },
      { master_id: master.id, position: 5, name: s.eyes, zone: "eyes", duration_minutes: 120, price: 3500, deposit_amount: 1000, correction_price: 0, ...primary },
      { master_id: master.id, position: 6, name: s.eyesCorrection, zone: "eyes", kind: "correction", duration_minutes: 90, price: 1500 },
      { master_id: master.id, position: 7, name: s.consultation, zone: "other", kind: "consultation", duration_minutes: 30, price: 0 },
    ]);
  }
  redirect("/m");
}
