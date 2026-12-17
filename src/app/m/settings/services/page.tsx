import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtMoney } from "@/lib/money";
import { ZONES } from "@/lib/types";
import { PageHeader, Section, Empty } from "@/components/page-header";
import { ToastOnLoad } from "@/components/toast-on-load";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default async function ServicesPage({ searchParams }: PageProps<"/m/settings/services">) {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const { data } = await supabase.from("services").select("*").eq("master_id", master.id)
    .order("is_active", { ascending: false }).order("position").order("name");
  const services = data ?? [];
  const money = (n: number) => fmtMoney(n, master.currency, locale);

  return (
    <>
      <ToastOnLoad message={typeof sp.ok === "string" ? sp.ok : undefined} />
      <PageHeader
        title={t.services.title}
        backHref="/m/settings"
        action={<Link href="/m/settings/services/new" className={buttonVariants({ size: "sm" })}><Plus /> {t.services.add}</Link>}
      />
      {services.length ? (
        ZONES.filter((z) => services.some((s) => s.zone === z)).map((zone) => (
          <Section key={zone} title={t.zone[zone]}>
            <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {services.filter((s) => s.zone === zone).map((s) => (
                <Link key={s.id} href={`/m/settings/services/${s.id}`} className={cn("flex items-center gap-3 p-3 hover:bg-muted/50", !s.is_active && "opacity-50")}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.kind[s.kind]} · {t.services.perVisit(s.duration_minutes)}
                      {s.deposit_amount > 0 ? ` · ${t.services.deposit} ${money(s.deposit_amount)}` : ""}
                    </div>
                  </div>
                  {!s.is_active ? <Badge variant="secondary">{t.common.archived}</Badge> : null}
                  <span className="font-medium tabular-nums">{money(s.price)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </Section>
        ))
      ) : (
        <Empty>{t.services.empty}</Empty>
      )}
    </>
  );
}
