import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtMoney } from "@/lib/money";
import { isValidDate } from "@/lib/time";
import { PageHeader, Section, Empty } from "@/components/page-header";
import { SlotPicker } from "@/components/slot-picker";
import { ConfirmSlot } from "@/components/confirm-slot";
import { bookSlot } from "../actions";

// Step 1: choose a service. Step 2: day and time (free times for its length).
export default async function BookPage({ searchParams }: PageProps<"/c/book">) {
  const { supabase, master } = await requireClient();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const { data } = await supabase.from("services").select("*").eq("master_id", master.id)
    .eq("is_active", true).eq("online_booking", true).order("position").order("name");
  const services = data ?? [];
  const service = services.find((s) => s.id === sp.service);
  const money = (n: number) => fmtMoney(n, master.currency, locale);

  if (!service) {
    return (
      <>
        <PageHeader title={t.client.bookTitle} subtitle={t.client.yourMaster(master.business_name || master.display_name)} />
        <Section title={t.client.pickService}>
          {services.length ? (
            <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {services.map((s) => (
                <Link key={s.id} href={`/c/book?service=${s.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.zone[s.zone]} · {t.services.perVisit(s.duration_minutes)}
                      {s.deposit_amount > 0 ? ` · ${t.services.deposit} ${money(s.deposit_amount)}` : ""}
                    </div>
                    {s.description ? <div className="mt-1 text-xs text-muted-foreground">{s.description}</div> : null}
                  </div>
                  <span className="font-medium tabular-nums">{s.price > 0 ? money(s.price) : ""}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          ) : (
            <Empty>{t.client.noServices}</Empty>
          )}
        </Section>
      </>
    );
  }

  const date = isValidDate(sp.date as string) ? (sp.date as string) : undefined;
  const at = typeof sp.at === "string" ? sp.at : undefined;
  const base = `/c/book?service=${service.id}`;
  const manual = master.booking_mode === "manual";

  return (
    <div className={at ? "pb-72" : undefined}>
      <PageHeader title={service.name} backHref="/c/book" subtitle={`${t.services.perVisit(service.duration_minutes)}${service.price > 0 ? ` · ${money(service.price)}` : ""}`} />
      <SlotPicker supabase={supabase} master={master} serviceId={service.id} baseHref={base} date={date} at={at} />
      {at ? (
        <ConfirmSlot
          at={at}
          tz={master.timezone}
          closeHref={`${base}${date ? `&date=${date}` : ""}`}
          hint={
            <>
              {manual ? t.client.manualHint(master.request_hold_hours) : t.client.autoHint}
              {service.deposit_amount > 0 ? <> {t.client.depositHint(money(service.deposit_amount))}</> : null}
            </>
          }
          submitLabel={manual ? t.client.sendRequest : t.client.book}
          action={bookSlot}
          hidden={{ service_id: service.id }}
        />
      ) : null}
    </div>
  );
}
