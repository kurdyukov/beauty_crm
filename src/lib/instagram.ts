/**
 * The bare Instagram handle from whatever the master typed: "@olena.brows",
 * "instagram.com/olena.brows/" or a full link. Empty input gives null; text
 * that is not a valid handle gives "" (the caller shows an error).
 */
export function instagramHandle(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const handle = raw
    .replace(/^(https?:\/\/)?(www\.)?(instagram\.com\/)?@?/i, "")
    .replace(/[/?#].*$/, "")
    .toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(handle) ? handle : "";
}

export const instagramUrl = (handle: string) => `https://instagram.com/${handle}`;
