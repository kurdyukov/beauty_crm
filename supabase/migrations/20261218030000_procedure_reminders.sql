-- =============================================================================
-- Correction and refresh reminders, for the master only.
-- Each procedure record carries its own reminder windows (weeks after the
-- procedure for a correction, months for a refresh); empty = no reminder.
-- The view procedure_reminders works out the status of each one:
--   done     a later record of the same client and zone exists, or a matching
--            visit (correction / refresh, same zone) was completed after it
--   booked   such a visit is confirmed and still ahead
--   upcoming the window has not opened yet
--   due      inside the window
--   overdue  past the window
-- =============================================================================
alter table public.procedure_records
  add column correction_weeks_min smallint check (correction_weeks_min between 1 and 52),
  add column correction_weeks_max smallint check (correction_weeks_max between 1 and 52),
  add column refresh_months_min   smallint check (refresh_months_min between 1 and 60),
  add column refresh_months_max   smallint check (refresh_months_max between 1 and 60),
  add constraint procedure_records_correction_window check (
    (correction_weeks_min is null) = (correction_weeks_max is null)
    and (correction_weeks_min is null or correction_weeks_min <= correction_weeks_max)),
  add constraint procedure_records_refresh_window check (
    (refresh_months_min is null) = (refresh_months_max is null)
    and (refresh_months_min is null or refresh_months_min <= refresh_months_max));

create index appointments_client_zone_idx on public.appointments (client_id, zone, starts_at);

create view public.procedure_reminders with (security_invoker = true) as
with windows as (
  select r.id as record_id, r.master_id, r.client_id, r.zone, r.performed_on, r.appointment_id,
         'correction'::text as kind,
         r.performed_on + r.correction_weeks_min * 7 as due_from,
         r.performed_on + r.correction_weeks_max * 7 as due_to,
         array['correction']::public.service_kind[] as visit_kinds
    from public.procedure_records r
   where r.correction_weeks_min is not null
  union all
  select r.id, r.master_id, r.client_id, r.zone, r.performed_on, r.appointment_id,
         'refresh',
         (r.performed_on + make_interval(months => r.refresh_months_min))::date,
         (r.performed_on + make_interval(months => r.refresh_months_max))::date,
         array['refresh', 'primary']::public.service_kind[]
    from public.procedure_records r
   where r.refresh_months_min is not null
)
select w.record_id, w.master_id, w.client_id, w.zone, w.performed_on, w.kind, w.due_from, w.due_to,
       v.id as visit_id, v.starts_at as visit_starts_at,
       case
         when exists (select 1 from public.procedure_records later
                       where later.client_id = w.client_id and later.zone = w.zone
                         and (later.performed_on, later.created_at) > (w.performed_on, r.created_at))
           or v.status = 'completed'                then 'done'
         when v.status = 'confirmed'                then 'booked'
         when today < w.due_from                    then 'upcoming'
         when today <= w.due_to                     then 'due'
         else 'overdue'
       end as status
  from windows w
  join public.procedure_records r on r.id = w.record_id
  join public.masters m on m.id = w.master_id
  cross join lateral (select (now() at time zone m.timezone)::date as today) d
  left join lateral (
    select a.id, a.starts_at, a.status
      from public.appointments a
     where a.client_id = w.client_id
       and a.zone = w.zone
       and a.kind = any (w.visit_kinds)
       and a.status in ('confirmed', 'completed')
       and a.id is distinct from w.appointment_id
       and (a.starts_at at time zone m.timezone)::date > w.performed_on
     order by a.starts_at
     limit 1
  ) v on true;

comment on view public.procedure_reminders is
  'Correction and refresh reminders per procedure record, with their status. Master only (RLS of the tables underneath).';

grant select on public.procedure_reminders to authenticated;
