import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];
export type Master = Tables["masters"]["Row"];
export type Client = Tables["clients"]["Row"];
export type Service = Tables["services"]["Row"];
export type Appointment = Tables["appointments"]["Row"];
export type BookingRequest = Tables["booking_requests"]["Row"];
export type AvailabilityRule = Tables["availability_rules"]["Row"];
export type BlockedPeriod = Tables["blocked_periods"]["Row"];
export type ProcedureRecord = Tables["procedure_records"]["Row"];
export type ProcedurePigment = Tables["procedure_pigments"]["Row"];
export type AppointmentStatus = Enums["appointment_status"];
export type RequestStatus = Enums["booking_request_status"];
export type Zone = Enums["treatment_zone"];
export type ServiceKind = Enums["service_kind"];

export const ZONES: Zone[] = ["brows", "lips", "eyes", "other"];
export const SERVICE_KINDS: ServiceKind[] = ["consultation", "primary", "correction", "refresh", "removal", "other"];

/** Result of a Server Action, shown by <ActionForm>. */
export type ActionState = { error?: string; ok?: string; data?: Record<string, string> } | null;
