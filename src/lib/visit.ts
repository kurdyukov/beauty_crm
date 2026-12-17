import type { Messages } from "@/lib/i18n/en";

/** Who a visit is for: the client card, else the name typed in, else "Without a client". */
export function visitTitle(
  a: { client: { full_name: string } | null; guest_name: string | null },
  t: Messages,
): string {
  return a.client?.full_name ?? a.guest_name ?? t.appointment.noClient;
}
