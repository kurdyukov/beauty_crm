import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** Private Storage bucket for procedure photos (see the procedure_photos migration). */
export const PHOTO_BUCKET = "client-photos";
export const PHOTO_KINDS = ["before", "after", "healed"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** How long a signed photo link works. Pages are rendered per request, so an hour is plenty. */
const SIGNED_URL_SECONDS = 60 * 60;

/** Signed links for many files in one call: path -> URL. Missing files are left out. */
export async function signedPhotoUrls(supabase: SupabaseClient<Database>, paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  const urls: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
  return urls;
}
