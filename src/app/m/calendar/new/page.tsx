import Link from "next/link";
import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { fmtDayOfInstant, isValidDate, today } from "@/lib/time";
import { PageHeader, Empty } from "@/components/page-header";
import { VisitForm } from "./visit-form";

export default async function NewVisitPage({ searchParams }: PageProps<"/m/calendar/new">) {
  const { supabase, master } = await requireMaster();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const date = isValidDate(sp.date as string) ? (sp.date as string) : today(master.timezone);
  const clientId = typeof sp.client === "string" ? sp.client : undefined;

  const [clientsRes, servicesRes, pastRes] = await Promise.all([
    supabase.from("clients").select("id, full_name").eq("master_id", master.id).eq("status", "active").order("full_name"),
    supabase.from("services").select("id, name, zone, kind, duration_minutes, price, deposit_amount")
      .eq("master_id", master.id).eq("is_active", true).order("position").order("name"),
    // Earlier primary and refresh visits, so a correction can point at the visit it corrects.
    supabase.from("appointments").select("id, client_id, zone, starts_at, service:services(name)")
      .eq("master_id", master.id).in("kind", ["primary", "refresh"]).neq("status", "cancelled")
      .order("starts_at", { ascending: false }).limit(300),
  ]);
  const clients = clientsRes.data ?? [];

  return (
    <>
      <PageHeader title={t.calendar.newVisit} backHref="/m/calendar" />
      {clients.length ? (
        <VisitForm
          clients={clients}
          services={servicesRes.data ?? []}
          pastVisits={(pastRes.data ?? []).map((v) => ({
            id: v.id,
            client_id: v.client_id,
            zone: v.zone,
            label: `${fmtDayOfInstant(v.starts_at, master.timezone, locale)} · ${v.service?.name ?? ""}`,
          }))}
          date={date}
          clientId={clientId}
          currency={master.currency}
        />
      ) : (
        <Empty>
          <Link href="/m/clients/new" className="text-primary">{t.appointment.noClients}</Link>
        </Empty>
      )}
    </>
  );
}
