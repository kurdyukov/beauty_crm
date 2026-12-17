import Link from "next/link";
import { ChevronRight, Plus, Search } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader, Empty } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default async function ClientsPage({ searchParams }: PageProps<"/m/clients">) {
  const { supabase, master } = await requireMaster();
  const { t } = await getI18n();
  const sp = await searchParams;
  const showInactive = sp.inactive === "1";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const { data } = await supabase
    .from("clients")
    .select("*")
    .eq("master_id", master.id)
    .eq("status", showInactive ? "inactive" : "active")
    .order("full_name");
  const all = data ?? [];
  const digits = q.replace(/\D/g, "");
  const clients = q
    ? all.filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          (c.email ?? "").includes(q) ||
          (!!c.instagram && c.instagram.includes(q.replace(/^@/, ""))) ||
          (digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits)),
      )
    : all;

  return (
    <>
      <PageHeader
        title={t.clients.title}
        action={<Link href="/m/clients/new" className={buttonVariants({ size: "sm" })}><Plus /> {t.clients.add}</Link>}
      />
      <form className="relative mb-4" role="search">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={q} placeholder={t.clients.searchPlaceholder} className="pl-9" type="search" aria-label={t.common.search} />
        {showInactive ? <input type="hidden" name="inactive" value="1" /> : null}
      </form>
      {clients.length ? (
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {clients.map((c) => (
            <Link key={c.id} href={`/m/clients/${c.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/50">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">
                {c.full_name.replace(/^@/, "").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.full_name}</div>
                <div className="truncate text-xs text-muted-foreground">{[c.instagram && c.first_name ? `@${c.instagram}` : null, c.phone || c.email].filter(Boolean).join(" · ")}</div>
              </div>
              <Badge variant={c.user_id ? "success" : "secondary"}>{c.user_id ? t.clients.hasApp : t.clients.noApp}</Badge>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </div>
      ) : (
        <Empty>{q ? t.clients.noMatch : t.clients.empty}</Empty>
      )}
      <div className="mt-4 text-center">
        <Link href={showInactive ? "/m/clients" : "/m/clients?inactive=1"} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          {showInactive ? t.clients.showActive : t.clients.showInactive}
        </Link>
      </div>
    </>
  );
}
