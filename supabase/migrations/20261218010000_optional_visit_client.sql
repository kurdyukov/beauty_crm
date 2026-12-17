-- =============================================================================
-- A visit may have no client card: walk-ins, a model, a quick booking the
-- master files later. Such a visit can carry a free-text name instead.
-- The composite foreign key (master_id, client_id) is MATCH SIMPLE, so a null
-- client_id skips it. Clients only ever see visits linked to their own card.
-- =============================================================================
alter table public.appointments alter column client_id drop not null;

alter table public.appointments
  add column guest_name text check (char_length(guest_name) between 1 and 120),
  add constraint appointments_guest_name_without_client
    check (client_id is null or guest_name is null);

comment on column public.appointments.guest_name is
  'Name for a visit without a client card. Cleared when a client is linked.';

grant insert (guest_name) on public.appointments to authenticated;
grant update (guest_name) on public.appointments to authenticated;
