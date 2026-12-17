import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { getI18n } from "@/lib/i18n/server";
import type { AppointmentStatus, RequestStatus } from "@/lib/types";

const APPOINTMENT: Record<AppointmentStatus, BadgeVariant> = {
  confirmed: "default",
  completed: "success",
  cancelled: "secondary",
  no_show: "destructive",
};
const REQUEST: Record<RequestStatus, BadgeVariant> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  expired: "secondary",
  withdrawn: "secondary",
};

export async function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return <Badge variant={APPOINTMENT[status]}>{(await getI18n()).t.appointment.status[status]}</Badge>;
}

export async function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <Badge variant={REQUEST[status]}>{(await getI18n()).t.requests.status[status]}</Badge>;
}
