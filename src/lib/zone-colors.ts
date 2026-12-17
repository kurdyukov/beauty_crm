import type { Zone } from "@/lib/types";

/** Dot colour per treatment zone, used in lists and the calendar grid. */
export const ZONE_DOT: Record<Zone, string> = {
  brows: "bg-amber-700",
  lips: "bg-rose-500",
  eyes: "bg-slate-800 dark:bg-slate-300",
  other: "bg-muted-foreground",
};
