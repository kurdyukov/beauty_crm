import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The logged-in user, or a redirect to the login page. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
});

/** The master workspace of the logged-in user, or null. */
export const getMaster = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("masters").select("*").eq("user_id", user.id).maybeSingle();
  return data;
});

export async function requireMaster() {
  const master = await getMaster();
  if (!master) redirect("/");
  const { supabase, user } = await requireUser();
  return { supabase, user, master };
}

/**
 * The client card of the logged-in user, with their master. With several
 * masters, the first active card is used for now.
 */
export const getClientCard = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("clients")
    .select("*, master:masters(*)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("joined_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data;
});

export async function requireClient() {
  const card = await getClientCard();
  if (!card || !card.master) redirect("/");
  const { supabase, user } = await requireUser();
  return { supabase, user, client: card, master: card.master };
}
