import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { BottomNav } from "@/components/bottom-nav";

// Master workspace: everything under /m needs a master account.
export default async function MasterLayout({ children }: LayoutProps<"/m">) {
  const { supabase, master } = await requireMaster();
  await supabase.rpc("expire_my_stale_requests");
  const { count } = await supabase
    .from("booking_requests")
    .select("id", { count: "exact", head: true })
    .eq("master_id", master.id)
    .eq("status", "pending");
  const { t } = await getI18n();

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-28">
      {children}
      <BottomNav
        items={[
          { href: "/m", label: t.nav.today, icon: "home", exact: true },
          { href: "/m/calendar", label: t.nav.calendar, icon: "calendar" },
          { href: "/m/clients", label: t.nav.clients, icon: "clients" },
          { href: "/m/requests", label: t.nav.requests, icon: "requests", badge: count ?? 0 },
          { href: "/m/settings", label: t.nav.settings, icon: "settings" },
        ]}
      />
    </div>
  );
}
