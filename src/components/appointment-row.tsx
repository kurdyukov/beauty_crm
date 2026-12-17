import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AppointmentStatusBadge } from "@/components/status-badge";
import { getI18n } from "@/lib/i18n/server";
import { fmtDayOfInstant, fmtTimeRange } from "@/lib/time";
import type { AppointmentStatus, Zone } from "@/lib/types";
import { cn } from "@/lib/utils";

const ZONE_DOT: Record<Zone, string> = {
  brows: "bg-amber-700",
  lips: "bg-rose-500",
  eyes: "bg-slate-800 dark:bg-slate-300",
  other: "bg-muted-foreground",
};

/** One visit in a list: time, client or service, a dot for the zone, status. */
export async function AppointmentRow({
  href,
  startsAt,
  endsAt,
  tz,
  title,
  subtitle,
  zone,
  status,
  showDay = false,
}: {
  href?: string;
  startsAt: string;
  endsAt: string;
  tz: string;
  title: string;
  subtitle?: React.ReactNode;
  zone?: Zone | null;
  status?: AppointmentStatus;
  showDay?: boolean;
}) {
  const { locale } = await getI18n();
  const body = (
    <>
      <div className="w-24 shrink-0 tabular-nums">
        {showDay ? <div className="text-xs text-muted-foreground">{fmtDayOfInstant(startsAt, tz, locale)}</div> : null}
        <div className="font-medium">{fmtTimeRange(startsAt, endsAt, tz, locale)}</div>
      </div>
      <div className={cn("min-w-0 flex-1", status === "cancelled" && "line-through opacity-60")}>
        <div className="flex items-center gap-1.5">
          {zone ? <span className={cn("size-2 shrink-0 rounded-full", ZONE_DOT[zone])} aria-hidden /> : null}
          <span className="truncate font-medium">{title}</span>
        </div>
        {subtitle ? <div className="truncate text-xs text-muted-foreground">{subtitle}</div> : null}
      </div>
      {status && status !== "confirmed" ? <AppointmentStatusBadge status={status} /> : null}
      {href ? <ChevronRight className="size-4 text-muted-foreground" /> : null}
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-border bg-card p-3 text-sm";
  return href ? (
    <Link href={href} className={cn(cls, "hover:bg-muted/50")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
