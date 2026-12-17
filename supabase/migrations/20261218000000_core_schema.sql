-- =============================================================================
-- Beauty CRM: core schema
--
-- Scope: masters (workspaces), clients, services, working hours, time off,
--        appointments, booking requests (new bookings and move requests),
--        notices to the client when the master moves a visit.
-- Later: correction and refresh cycles, health questionnaire and consent,
--        procedure records, photos, deposits and payments, aftercare
--        (see docs/data-model.md).
--
-- Conventions
--   * Every business table carries master_id: the workspace that owns the row.
--     Children reference parents by (master_id, id), so a row can never point
--     at another master's client, service or visit.
--   * Instants are timestamptz. Working hours are local clock times read in
--     the master's time zone (default Europe/Prague), so daylight saving works.
--   * Status values are stable English codes; the app translates them
--     (uk, cs, en).
--   * Clients only read tables. Every client action (booking, move request,
--     withdraw, accepting an invite, editing own contact fields) goes through a
--     function that checks the rules in one transaction.
--   * Double booking is prevented inside the database, not only in the app.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- Helpers used by the security rules. This schema is not exposed by the Data API.
create schema if not exists private;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Code lists
-- -----------------------------------------------------------------------------
create type public.app_locale             as enum ('uk', 'cs', 'en');
create type public.booking_mode           as enum ('automatic', 'manual');
create type public.client_status          as enum ('active', 'inactive');
create type public.treatment_zone         as enum ('brows', 'lips', 'eyes', 'other');
create type public.service_kind           as enum ('consultation', 'primary', 'correction', 'refresh', 'removal', 'other');
create type public.appointment_status     as enum ('confirmed', 'completed', 'cancelled', 'no_show');
create type public.appointment_origin     as enum ('master', 'client_auto_booking', 'request_approval');
create type public.cancelled_by           as enum ('master', 'client');
create type public.booking_request_kind   as enum ('new', 'change');
create type public.booking_request_status as enum ('pending', 'approved', 'rejected', 'expired', 'withdrawn');

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- -----------------------------------------------------------------------------
create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- profiles: one row per login, master or client
-- -----------------------------------------------------------------------------
create table public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  locale      public.app_locale not null default 'uk',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Personal settings of a login (master or client), e.g. interface language.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create the profile at sign-up, in the language the account was created in.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (user_id, full_name, locale)
  values (new.id,
          nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
          case when v_locale in ('uk', 'cs', 'en') then v_locale::public.app_locale else 'uk' end)
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- masters: the workspace and its booking rules
-- -----------------------------------------------------------------------------
create table public.masters (
  id                          uuid primary key default gen_random_uuid(),
  user_id                     uuid not null unique references auth.users (id) on delete restrict,
  display_name                text not null check (length(trim(display_name)) > 0),
  business_name               text,
  phone                       text,
  address                     text,
  instagram                   text,
  timezone                    text not null default 'Europe/Prague',
  default_locale              public.app_locale not null default 'uk',
  currency                    char(3) not null default 'CZK',
  booking_mode                public.booking_mode not null default 'manual',
  buffer_minutes              int not null default 15  check (buffer_minutes between 0 and 240),
  slot_interval_minutes       int not null default 30  check (slot_interval_minutes between 5 and 240),
  min_booking_notice_minutes  int not null default 720 check (min_booking_notice_minutes between 0 and 20160),
  max_booking_horizon_days    int not null default 90  check (max_booking_horizon_days between 1 and 365),
  request_hold_hours          int not null default 24  check (request_hold_hours between 1 and 168),
  late_cancel_hours           int not null default 48  check (late_cancel_hours between 0 and 336),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
comment on table public.masters is 'One master workspace. Owns all business data through master_id.';
comment on column public.masters.request_hold_hours is 'How long a pending booking or move request holds its slot.';
comment on column public.masters.buffer_minutes is 'Minimum gap between visits when clients book (cleaning, setup).';
comment on column public.masters.late_cancel_hours is 'A client cancellation closer than this to the start is late (deposit kept).';

create trigger masters_updated_at before update on public.masters
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- clients: a client card in one master's workspace
--   This is also the master-client relationship: one row per (master, person).
--   The same login can hold cards with several masters; each master sees only
--   their own card.
-- -----------------------------------------------------------------------------
create table public.clients (
  id                  uuid primary key default gen_random_uuid(),
  master_id           uuid not null references public.masters (id) on delete cascade,
  user_id             uuid references auth.users (id) on delete set null,
  full_name           text not null check (length(trim(full_name)) > 0),
  phone               text,
  email               text,
  birth_date          date,
  instagram           text,
  source              text,          -- how the client found the master (Instagram, referral, ...)
  preferred_locale    public.app_locale,
  status              public.client_status not null default 'active',
  invite_token_hash   bytea,
  invite_expires_at   timestamptz,
  joined_at           timestamptz,
  deactivated_at      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (master_id, id),
  unique (master_id, user_id)
);
create unique index clients_master_email_uq on public.clients (master_id, lower(email)) where email is not null;
create unique index clients_invite_token_uq on public.clients (invite_token_hash) where invite_token_hash is not null;
create index clients_user_id_idx on public.clients (user_id) where user_id is not null;
create index clients_master_name_idx on public.clients (master_id, lower(full_name));
comment on table public.clients is 'Client card in a master workspace (= master-client relationship). user_id is set when the client accepts the invite.';

create trigger clients_updated_at before update on public.clients
  for each row execute function private.set_updated_at();

-- Private master notes about a client (separate table: clients can read their own card).
create table public.client_notes (
  id          uuid primary key default gen_random_uuid(),
  master_id   uuid not null,
  client_id   uuid not null,
  body        text not null check (length(trim(body)) > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete cascade
);
create index client_notes_client_idx on public.client_notes (client_id, created_at desc);

create trigger client_notes_updated_at before update on public.client_notes
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- services: the master's catalog, e.g. "Powder brows", "Lip blush correction"
-- -----------------------------------------------------------------------------
create table public.services (
  id                    uuid primary key default gen_random_uuid(),
  master_id             uuid not null references public.masters (id) on delete cascade,
  name                  text not null check (length(trim(name)) > 0),
  description           text,
  zone                  public.treatment_zone not null default 'other',
  kind                  public.service_kind not null default 'primary',
  duration_minutes      int not null check (duration_minutes between 10 and 600),
  price                 numeric(10,2) not null default 0 check (price >= 0),
  deposit_amount        numeric(10,2) not null default 0 check (deposit_amount >= 0),
  correction_weeks_min  int check (correction_weeks_min between 1 and 26),
  correction_weeks_max  int check (correction_weeks_max between 1 and 26),
  correction_price      numeric(10,2) check (correction_price >= 0),
  refresh_months_min    int check (refresh_months_min between 1 and 60),
  refresh_months_max    int check (refresh_months_max between 1 and 60),
  online_booking        boolean not null default true,
  color                 text,
  position              int not null default 0,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (master_id, id),
  check (deposit_amount <= price or price = 0),
  check (correction_weeks_min is null or correction_weeks_max is null or correction_weeks_min <= correction_weeks_max),
  check (refresh_months_min is null or refresh_months_max is null or refresh_months_min <= refresh_months_max)
);
create index services_master_idx on public.services (master_id, position, name);
comment on table public.services is 'A service in the master catalog. Archived (is_active = false), never deleted.';
comment on column public.services.correction_weeks_min is 'Primary procedures: the correction window opens this many weeks after the visit.';
comment on column public.services.correction_price is 'Price of the correction after this primary; 0 = included, empty = the correction service price.';
comment on column public.services.refresh_months_min is 'A refresh is due this many months after the last procedure in the zone.';

create trigger services_updated_at before update on public.services
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- availability_rules: working hours (local time, master time zone)
-- -----------------------------------------------------------------------------
create table public.availability_rules (
  id          uuid primary key default gen_random_uuid(),
  master_id   uuid not null references public.masters (id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 7),   -- ISO: 1 = Monday ... 7 = Sunday
  start_time  time not null,
  end_time    time not null,
  valid_from  date,
  valid_to    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (start_time < end_time),
  check (valid_from is null or valid_to is null or valid_from <= valid_to)
);
create index availability_rules_master_idx on public.availability_rules (master_id, weekday);

create trigger availability_rules_updated_at before update on public.availability_rules
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- blocked_periods: holidays, breaks, any time the master is unavailable
-- -----------------------------------------------------------------------------
create table public.blocked_periods (
  id          uuid primary key default gen_random_uuid(),
  master_id   uuid not null references public.masters (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  period      tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  reason      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (starts_at < ends_at)
);
create index blocked_periods_master_period_idx on public.blocked_periods using gist (master_id, period);

create trigger blocked_periods_updated_at before update on public.blocked_periods
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- appointments: the visits
--   zone, kind, price and deposit are copied from the service when booked, so
--   later catalog changes do not rewrite history.
-- -----------------------------------------------------------------------------
create table public.appointments (
  id                       uuid primary key default gen_random_uuid(),
  master_id                uuid not null references public.masters (id) on delete cascade,
  client_id                uuid not null,
  service_id               uuid,
  zone                     public.treatment_zone,
  kind                     public.service_kind,
  starts_at                timestamptz not null,
  ends_at                  timestamptz not null,
  time_range               tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  status                   public.appointment_status not null default 'confirmed',
  origin                   public.appointment_origin not null default 'master',
  price                    numeric(10,2) check (price >= 0),
  deposit_amount           numeric(10,2) check (deposit_amount >= 0),
  corrects_appointment_id  uuid,          -- a correction or refresh points at the earlier visit
  location                 text,
  notes                    text,          -- visible to the client
  cancelled_at             timestamptz,
  cancelled_by             public.cancelled_by,
  is_late_cancellation     boolean not null default false,
  cancellation_reason      text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (master_id, id),
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete restrict,
  foreign key (master_id, service_id) references public.services (master_id, id),
  foreign key (master_id, corrects_appointment_id) references public.appointments (master_id, id),
  check (starts_at < ends_at),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check (corrects_appointment_id is distinct from id),
  -- No two active visits of one master may overlap. Enforced by the database,
  -- also under simultaneous requests.
  constraint appointments_no_overlap
    exclude using gist (master_id with =, time_range with &&) where (status <> 'cancelled')
);
create index appointments_client_idx on public.appointments (client_id, starts_at);
create index appointments_master_start_idx on public.appointments (master_id, starts_at);
comment on table public.appointments is 'Visits. Never deleted: cancel instead, so history stays auditable.';
comment on column public.appointments.notes is 'Shown to the client. Private notes go to appointment_private_notes.';

create trigger appointments_updated_at before update on public.appointments
  for each row execute function private.set_updated_at();

-- Copy zone, kind, price and deposit from the service when they are not given.
-- A correction that points at a primary takes the primary's correction price.
-- Changing the service later refreshes zone and kind, and the price and deposit
-- unless they are changed in the same update.
create function private.fill_appointment_from_service() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_service public.services;
  v_price   numeric(10,2);
begin
  if new.service_id is null then
    return new;
  end if;
  select * into v_service from public.services
   where id = new.service_id and master_id = new.master_id;
  if not found then
    return new;   -- the foreign key reports it
  end if;

  v_price := v_service.price;
  if v_service.kind = 'correction' and new.corrects_appointment_id is not null then
    select coalesce(s.correction_price, v_service.price) into v_price
      from public.appointments a join public.services s on s.id = a.service_id
     where a.id = new.corrects_appointment_id and a.master_id = new.master_id;
    v_price := coalesce(v_price, v_service.price);
  end if;

  if tg_op = 'INSERT' then
    new.zone           := coalesce(new.zone, v_service.zone);
    new.kind           := coalesce(new.kind, v_service.kind);
    new.price          := coalesce(new.price, v_price);
    new.deposit_amount := coalesce(new.deposit_amount, v_service.deposit_amount);
  else
    new.zone := v_service.zone;
    new.kind := v_service.kind;
    if new.price is not distinct from old.price then
      new.price := v_price;
    end if;
    if new.deposit_amount is not distinct from old.deposit_amount then
      new.deposit_amount := v_service.deposit_amount;
    end if;
  end if;
  return new;
end $$;

create trigger appointments_fill_from_service
  before insert on public.appointments
  for each row execute function private.fill_appointment_from_service();
create trigger appointments_refill_from_service
  before update of service_id on public.appointments
  for each row when (old.service_id is distinct from new.service_id)
  execute function private.fill_appointment_from_service();

-- Fill in or clear the cancellation fields when the status changes.
create function private.stamp_appointment_cancellation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    new.cancelled_by := coalesce(new.cancelled_by, 'master');
    if new.cancelled_by = 'master' then
      new.is_late_cancellation := false;   -- only a client cancellation can be late
    end if;
  else
    new.cancelled_at := null;
    new.cancelled_by := null;
    new.is_late_cancellation := false;
  end if;
  return new;
end $$;

create trigger appointments_stamp_cancellation
  before insert or update of status, cancelled_by, is_late_cancellation on public.appointments
  for each row execute function private.stamp_appointment_cancellation();

-- The master's private note on a visit (one per visit). Separate table because
-- a client can read every column of their own appointments.
create table public.appointment_private_notes (
  appointment_id  uuid primary key,
  master_id       uuid not null,
  body            text not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (master_id, appointment_id) references public.appointments (master_id, id) on delete cascade
);

create trigger appointment_private_notes_updated_at before update on public.appointment_private_notes
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- booking_requests: new-booking requests and move requests
--   A pending request holds its requested slot until expires_at.
--   A move request never touches the visit until it is approved.
-- -----------------------------------------------------------------------------
create table public.booking_requests (
  id                        uuid primary key default gen_random_uuid(),
  master_id                 uuid not null references public.masters (id) on delete cascade,
  client_id                 uuid not null,
  kind                      public.booking_request_kind not null,
  appointment_id            uuid,          -- the visit to move (change requests only)
  service_id                uuid,
  requested_starts_at       timestamptz not null,
  requested_ends_at         timestamptz not null,
  requested_range           tstzrange generated always as (tstzrange(requested_starts_at, requested_ends_at, '[)')) stored,
  original_starts_at        timestamptz,   -- the visit's time when the move was asked
  original_ends_at          timestamptz,
  status                    public.booking_request_status not null default 'pending',
  expires_at                timestamptz not null,
  client_note               text,
  master_note               text,
  decided_at                timestamptz,
  decided_by                uuid references auth.users (id) on delete set null,
  resulting_appointment_id  uuid,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete restrict,
  foreign key (master_id, appointment_id) references public.appointments (master_id, id),
  foreign key (master_id, resulting_appointment_id) references public.appointments (master_id, id),
  foreign key (master_id, service_id) references public.services (master_id, id),
  check (requested_starts_at < requested_ends_at),
  check ((kind = 'change') = (appointment_id is not null)),
  check ((kind = 'new') <= (service_id is not null)),
  check ((status = 'pending') = (decided_at is null)),
  -- Two pending requests can never hold overlapping time for one master.
  constraint booking_requests_no_overlapping_holds
    exclude using gist (master_id with =, requested_range with &&) where (status = 'pending')
);
create unique index booking_requests_one_pending_change_uq
  on public.booking_requests (appointment_id) where kind = 'change' and status = 'pending';
create index booking_requests_master_status_idx on public.booking_requests (master_id, status, requested_starts_at);
create index booking_requests_client_idx on public.booking_requests (client_id, created_at desc);
comment on table public.booking_requests is 'Client requests for a new visit or to move one. Own lifecycle, separate from the visit status.';

create trigger booking_requests_updated_at before update on public.booking_requests
  for each row execute function private.set_updated_at();

-- =============================================================================
-- Double-booking protection across visits and pending requests
--
-- Each table has its own exclusion constraint (above). Overlaps between the
-- two tables are checked by triggers that first take a per-master lock, so two
-- simultaneous bookings for one master are handled one after the other.
-- (Generated range columns are not filled yet in BEFORE triggers, so the
-- triggers build the range from the start and end columns.)
-- =============================================================================
create function private.lock_master_calendar(p_master_id uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('master-calendar:' || p_master_id::text, 0));
$$;

-- Mark requests whose hold has run out as expired.
create function private.expire_stale_requests(p_master_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.booking_requests
     set status = 'expired', decided_at = now()
   where master_id = p_master_id
     and status = 'pending'
     and expires_at <= now();
$$;

create function private.guard_request_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'pending' then
    return new;
  end if;

  perform private.lock_master_calendar(new.master_id);
  perform private.expire_stale_requests(new.master_id);

  if exists (
    select 1 from public.appointments a
     where a.master_id = new.master_id
       and a.status <> 'cancelled'
       and a.time_range && tstzrange(new.requested_starts_at, new.requested_ends_at, '[)')
       and a.id is distinct from new.appointment_id     -- a move may overlap its own visit
  ) then
    raise exception 'The requested time overlaps an existing appointment'
      using errcode = '23P01', hint = 'slot_taken';
  end if;
  return new;
end $$;

create trigger booking_requests_guard_hold
  before insert or update of requested_starts_at, requested_ends_at, status on public.booking_requests
  for each row execute function private.guard_request_hold();

create function private.guard_appointment_slot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and old.status <> 'cancelled' then
    return new;  -- time unchanged
  end if;

  perform private.lock_master_calendar(new.master_id);

  if exists (
    select 1 from public.booking_requests r
     where r.master_id = new.master_id
       and r.status = 'pending'
       and r.expires_at > now()
       and r.requested_range && tstzrange(new.starts_at, new.ends_at, '[)')
       and r.appointment_id is distinct from new.id
  ) then
    raise exception 'The time is held by a pending booking request'
      using errcode = '23P01', hint = 'slot_held_by_request';
  end if;
  return new;
end $$;

create trigger appointments_guard_slot
  before insert or update of starts_at, ends_at, status on public.appointments
  for each row execute function private.guard_appointment_slot();

-- When a visit is cancelled, close any pending move request for it.
create function private.close_requests_of_cancelled_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_requests
     set status = 'rejected', decided_at = now(),
         master_note = coalesce(master_note, 'Appointment was cancelled')
   where appointment_id = new.id and status = 'pending';
  return new;
end $$;

create trigger appointments_close_requests
  after update of status on public.appointments
  for each row when (new.status = 'cancelled' and old.status <> 'cancelled')
  execute function private.close_requests_of_cancelled_appointment();

-- =============================================================================
-- client_notifications: the client is told when the master moves a visit
--   Written by a trigger only, shown in the client portal until read.
--   Email and push can later be sent from the same rows.
-- =============================================================================
create table public.client_notifications (
  id              uuid primary key default gen_random_uuid(),
  master_id       uuid not null references public.masters (id) on delete cascade,
  client_id       uuid not null,
  kind            text not null default 'appointment_moved' check (kind in ('appointment_moved')),
  appointment_id  uuid not null,
  old_starts_at   timestamptz not null,
  old_ends_at     timestamptz not null,
  new_starts_at   timestamptz not null,
  new_ends_at     timestamptz not null,
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete cascade,
  foreign key (master_id, appointment_id) references public.appointments (master_id, id) on delete cascade
);
create index client_notifications_unread_idx on public.client_notifications (client_id, created_at desc) where read_at is null;
create unique index client_notifications_one_open_uq on public.client_notifications (appointment_id)
  where read_at is null and kind = 'appointment_moved';

create function private.notify_appointment_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_open public.client_notifications;
begin
  -- The client's own move request was just approved: they know already.
  if exists (
    select 1 from public.booking_requests r
     where r.appointment_id = new.id and r.kind = 'change'
       and r.status = 'approved' and r.decided_at = now()
  ) then
    delete from public.client_notifications
     where appointment_id = new.id and kind = 'appointment_moved' and read_at is null;
    return null;
  end if;

  if new.status <> 'confirmed' or new.starts_at <= now() then
    return null;
  end if;

  -- The master has decided the time: close the client's pending move request.
  update public.booking_requests
     set status = 'rejected', decided_at = now(), decided_by = auth.uid()
   where appointment_id = new.id and kind = 'change' and status = 'pending';

  if not exists (select 1 from public.clients c where c.id = new.client_id and c.user_id is not null) then
    return null;
  end if;

  select * into v_open from public.client_notifications
   where appointment_id = new.id and kind = 'appointment_moved' and read_at is null
   for update;

  if not found then
    insert into public.client_notifications
      (master_id, client_id, appointment_id, old_starts_at, old_ends_at, new_starts_at, new_ends_at)
    values
      (new.master_id, new.client_id, new.id, old.starts_at, old.ends_at, new.starts_at, new.ends_at);
  elsif v_open.old_starts_at = new.starts_at and v_open.old_ends_at = new.ends_at then
    delete from public.client_notifications where id = v_open.id;   -- moved back
  else
    update public.client_notifications
       set new_starts_at = new.starts_at, new_ends_at = new.ends_at, created_at = now()
     where id = v_open.id;
  end if;
  return null;
end $$;

create trigger appointments_notify_moved
  after update of starts_at, ends_at on public.appointments
  for each row when ((old.starts_at, old.ends_at) is distinct from (new.starts_at, new.ends_at))
  execute function private.notify_appointment_moved();

-- =============================================================================
-- Who is asking? Helpers for the security rules
-- =============================================================================
create function private.current_master_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.masters m where m.user_id = auth.uid();
$$;

-- Client cards (any master) that belong to the current login.
create function private.current_client_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c where c.user_id = auth.uid();
$$;

-- Masters the current login is an active client of.
create function private.current_client_master_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.master_id from public.clients c
   where c.user_id = auth.uid() and c.status = 'active';
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles                  enable row level security;
alter table public.masters                   enable row level security;
alter table public.clients                   enable row level security;
alter table public.client_notes              enable row level security;
alter table public.services                  enable row level security;
alter table public.availability_rules        enable row level security;
alter table public.blocked_periods           enable row level security;
alter table public.appointments              enable row level security;
alter table public.appointment_private_notes enable row level security;
alter table public.booking_requests          enable row level security;
alter table public.client_notifications      enable row level security;

-- profiles: only your own
create policy profiles_own_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy profiles_own_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- masters: the owner manages it; their clients read it (name, address, rules)
create policy masters_owner_all on public.masters for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy masters_client_select on public.masters for select to authenticated
  using (id in (select private.current_client_master_ids()));

-- clients: the master manages their cards; a client reads only their own card
create policy clients_master_all on public.clients for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy clients_self_select on public.clients for select to authenticated
  using (user_id = (select auth.uid()));

-- client_notes, appointment_private_notes: master only
create policy client_notes_master_all on public.client_notes for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy appointment_private_notes_master_all on public.appointment_private_notes for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));

-- services: master manages; their clients read the catalog (names of past
-- visits included). Online booking is checked by request_booking().
create policy services_master_all on public.services for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy services_client_select on public.services for select to authenticated
  using (master_id in (select private.current_client_master_ids()));

-- availability_rules, blocked_periods: master only. Clients see free times
-- through get_available_slots(), which never says why a time is unavailable.
create policy availability_rules_master_all on public.availability_rules for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy blocked_periods_master_all on public.blocked_periods for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));

-- appointments: master reads, creates and edits (no deleting); a client reads their own
create policy appointments_master_select on public.appointments for select to authenticated
  using (master_id = (select private.current_master_id()));
create policy appointments_master_insert on public.appointments for insert to authenticated
  with check (master_id = (select private.current_master_id()));
create policy appointments_master_update on public.appointments for update to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy appointments_client_select on public.appointments for select to authenticated
  using (client_id in (select private.current_client_ids()));

-- booking_requests: read-only for both sides; changes go through functions
create policy booking_requests_master_select on public.booking_requests for select to authenticated
  using (master_id = (select private.current_master_id()));
create policy booking_requests_client_select on public.booking_requests for select to authenticated
  using (client_id in (select private.current_client_ids()));

-- client_notifications: both sides read; nobody writes directly
create policy client_notifications_client_select on public.client_notifications for select to authenticated
  using (client_id in (select private.current_client_ids()));
create policy client_notifications_master_select on public.client_notifications for select to authenticated
  using (master_id = (select private.current_master_id()));

-- Table privileges. Start from nothing, whatever the project's "grant API
-- access to new tables automatically" setting is, so the column lists below
-- are the only writes allowed.
revoke all on all tables in schema public from anon, authenticated;

-- Logged-out visitors (anon) get nothing. Where only some
-- columns may be written, the grant lists them; system columns (ids, account
-- links, invite hashes, timestamps) stay protected.
grant select                         on public.profiles  to authenticated;
grant update (full_name, locale)     on public.profiles  to authenticated;
grant select                         on public.masters   to authenticated;
grant insert (user_id, display_name, business_name, phone, address, instagram, timezone,
              default_locale, currency, booking_mode, buffer_minutes, slot_interval_minutes,
              min_booking_notice_minutes, max_booking_horizon_days, request_hold_hours,
              late_cancel_hours)
                                     on public.masters   to authenticated;
grant update (display_name, business_name, phone, address, instagram, timezone,
              default_locale, currency, booking_mode, buffer_minutes, slot_interval_minutes,
              min_booking_notice_minutes, max_booking_horizon_days, request_hold_hours,
              late_cancel_hours)
                                     on public.masters   to authenticated;
grant select, delete                 on public.clients   to authenticated;
grant insert (master_id, full_name, phone, email, birth_date, instagram, source,
              preferred_locale, status, deactivated_at)
                                     on public.clients   to authenticated;
grant update (full_name, phone, email, birth_date, instagram, source,
              preferred_locale, status, deactivated_at)
                                     on public.clients   to authenticated;
grant select, insert, update, delete on public.client_notes              to authenticated;
grant select, insert, update, delete on public.appointment_private_notes to authenticated;
grant select                         on public.services  to authenticated;
grant insert (master_id, name, description, zone, kind, duration_minutes, price, deposit_amount,
              correction_weeks_min, correction_weeks_max, correction_price,
              refresh_months_min, refresh_months_max, online_booking, color, position, is_active)
                                     on public.services  to authenticated;
grant update (name, description, zone, kind, duration_minutes, price, deposit_amount,
              correction_weeks_min, correction_weeks_max, correction_price,
              refresh_months_min, refresh_months_max, online_booking, color, position, is_active)
                                     on public.services  to authenticated;
grant select, insert, update, delete on public.availability_rules to authenticated;
grant select, insert, update, delete on public.blocked_periods    to authenticated;
grant select                         on public.appointments       to authenticated;
grant insert (master_id, client_id, service_id, zone, kind, starts_at, ends_at, status,
              price, deposit_amount, corrects_appointment_id, location, notes,
              cancelled_by, is_late_cancellation, cancellation_reason)
                                     on public.appointments       to authenticated;
grant update (client_id, service_id, zone, kind, starts_at, ends_at, status,
              price, deposit_amount, corrects_appointment_id, location, notes,
              cancelled_by, is_late_cancellation, cancellation_reason)
                                     on public.appointments       to authenticated;
grant select                         on public.booking_requests     to authenticated;
grant select                         on public.client_notifications to authenticated;
grant all on all tables in schema public to service_role;

-- =============================================================================
-- Free times
-- =============================================================================

-- Internal: free start times of a master between two local dates (inclusive).
-- p_ignore_appointment_id lets a client move a visit to a time that overlaps
-- the visit itself (e.g. 30 minutes later).
create function private.available_slots(
  p_master_id             uuid,
  p_from                  date,
  p_to                    date,
  p_duration_minutes      int,
  p_ignore_appointment_id uuid default null
) returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with m as (
    select * from public.masters where id = p_master_id
  ),
  days as (
    select d::date as day
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  ),
  windows as (
    select ((days.day + r.start_time) at time zone m.timezone) as w_start,
           ((days.day + r.end_time)   at time zone m.timezone) as w_end
      from days
      cross join m
      join public.availability_rules r
        on r.master_id = m.id
       and r.weekday = extract(isodow from days.day)
       and (r.valid_from is null or days.day >= r.valid_from)
       and (r.valid_to   is null or days.day <= r.valid_to)
  ),
  candidates as (
    select distinct gs as s, gs + make_interval(mins => p_duration_minutes) as e
      from windows w
      cross join m
      cross join lateral generate_series(
        w.w_start,
        w.w_end - make_interval(mins => p_duration_minutes),
        make_interval(mins => m.slot_interval_minutes)
      ) gs
  )
  select c.s, c.e
    from candidates c
    cross join m
   where c.s >= now() + make_interval(mins => m.min_booking_notice_minutes)
     and c.s <= now() + make_interval(days => m.max_booking_horizon_days)
     and not exists (
       select 1 from public.blocked_periods b
        where b.master_id = m.id
          and b.period && tstzrange(c.s, c.e, '[)'))
     and not exists (
       select 1 from public.appointments a
        where a.master_id = m.id
          and a.status <> 'cancelled'
          and a.id is distinct from p_ignore_appointment_id
          and tstzrange(a.starts_at - make_interval(mins => m.buffer_minutes),
                        a.ends_at   + make_interval(mins => m.buffer_minutes), '[)')
              && tstzrange(c.s, c.e, '[)'))
     and not exists (
       select 1 from public.booking_requests br
        where br.master_id = m.id
          and br.status = 'pending'
          and br.expires_at > now()
          and br.requested_range && tstzrange(c.s, c.e, '[)'))
   order by c.s;
$$;

-- Public: free times for a service (or a given length), for the master or one
-- of their active clients.
create function public.get_available_slots(
  p_master_id              uuid,
  p_from                   date,
  p_to                     date,
  p_service_id             uuid default null,
  p_reschedule_appointment uuid default null
) returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_minutes int;
begin
  if p_master_id is distinct from private.current_master_id()
     and p_master_id not in (select private.current_client_master_ids()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 62 then
    raise exception 'Date range must be 0 to 62 days' using errcode = '22023';
  end if;

  if p_reschedule_appointment is not null then
    select extract(epoch from (a.ends_at - a.starts_at))::int / 60 into v_minutes
      from public.appointments a
     where a.id = p_reschedule_appointment and a.master_id = p_master_id
       and (a.client_id in (select private.current_client_ids())
            or a.master_id = private.current_master_id());
    if v_minutes is null then
      raise exception 'Unknown appointment' using errcode = '22023';
    end if;
  elsif p_service_id is not null then
    select s.duration_minutes into v_minutes from public.services s
     where s.id = p_service_id and s.master_id = p_master_id and s.is_active;
    if v_minutes is null then
      raise exception 'Unknown service' using errcode = '22023';
    end if;
  else
    raise exception 'A service or an appointment is required' using errcode = '22023';
  end if;

  return query
    select a.starts_at, a.ends_at
      from private.available_slots(p_master_id, p_from, p_to, v_minutes, p_reschedule_appointment) a;
end $$;

-- Internal: is this exact start bookable right now?
create function private.is_slot_bookable(
  p_master_id uuid, p_starts_at timestamptz, p_minutes int, p_ignore_appointment_id uuid default null
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.masters m,
           lateral private.available_slots(
             m.id,
             (p_starts_at at time zone m.timezone)::date,
             (p_starts_at at time zone m.timezone)::date,
             p_minutes, p_ignore_appointment_id) a
     where m.id = p_master_id and a.starts_at = p_starts_at);
$$;

-- =============================================================================
-- Client actions
-- =============================================================================

-- Master: create (or replace) the invite token for a client card. Only a hash
-- is stored; the returned token goes into the invite link.
create function public.create_client_invite(p_client_id uuid, p_valid_days int default 14)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update public.clients
     set invite_token_hash = sha256(convert_to(v_token, 'UTF8')),
         invite_expires_at = now() + make_interval(days => greatest(1, least(p_valid_days, 60)))
   where id = p_client_id
     and master_id = private.current_master_id()
     and user_id is null;
  if not found then
    raise exception 'Client not found or already linked to an account' using errcode = '22023';
  end if;
  return v_token;
end $$;

-- Anyone with the link: who invites me? (Shown on the invite page before sign-up.)
create function public.get_invite_info(p_token text)
returns table (master_name text, business_name text, client_name text)
language sql stable security definer set search_path = '' as $$
  select m.display_name, m.business_name, c.full_name
    from public.clients c join public.masters m on m.id = c.master_id
   where c.invite_token_hash = sha256(convert_to(p_token, 'UTF8'))
     and c.invite_expires_at > now()
     and c.user_id is null;
$$;

-- Client: accept an invite after signing up or logging in.
create function public.accept_client_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
begin
  if auth.uid() is null then
    raise exception 'Login required' using errcode = '42501';
  end if;

  select * into v_client from public.clients
   where invite_token_hash = sha256(convert_to(p_token, 'UTF8'))
   for update;

  if not found or v_client.invite_expires_at < now() or v_client.user_id is not null then
    raise exception 'Invite link is invalid or expired' using errcode = '22023';
  end if;
  if exists (select 1 from public.clients
              where master_id = v_client.master_id and user_id = auth.uid()) then
    raise exception 'You are already a client of this master' using errcode = '23505';
  end if;

  update public.clients
     set user_id = auth.uid(), joined_at = now(),
         invite_token_hash = null, invite_expires_at = null
   where id = v_client.id;
  return v_client.id;
end $$;

-- Client: edit own contact fields on the card.
create function public.update_my_client_info(
  p_client_id  uuid,
  p_phone      text,
  p_birth_date date,
  p_instagram  text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.clients
     set phone      = nullif(trim(p_phone), ''),
         birth_date = p_birth_date,
         instagram  = nullif(trim(p_instagram), '')
   where id = p_client_id and user_id = auth.uid();
  if not found then
    raise exception 'Client card not found' using errcode = '42501';
  end if;
end $$;

-- Client: book a service. Automatic mode creates the visit straight away;
-- manual mode creates a pending request that holds the slot.
-- Returns {"type": "appointment" | "request", "id": "<uuid>"}.
create function public.request_booking(
  p_master_id  uuid,
  p_service_id uuid,
  p_starts_at  timestamptz,
  p_note       text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_master   public.masters;
  v_service  public.services;
  v_client   uuid;
  v_id       uuid;
begin
  select c.id into v_client from public.clients c
   where c.master_id = p_master_id and c.user_id = auth.uid() and c.status = 'active';
  if v_client is null then
    raise exception 'You are not an active client of this master' using errcode = '42501';
  end if;
  select * into v_service from public.services
   where id = p_service_id and master_id = p_master_id and is_active and online_booking;
  if not found then
    raise exception 'This service cannot be booked online' using errcode = '22023';
  end if;
  select * into v_master from public.masters where id = p_master_id;

  perform private.lock_master_calendar(p_master_id);
  perform private.expire_stale_requests(p_master_id);

  if not private.is_slot_bookable(p_master_id, p_starts_at, v_service.duration_minutes) then
    raise exception 'This time is not available' using errcode = '23P01', hint = 'slot_unavailable';
  end if;

  if v_master.booking_mode = 'automatic' then
    insert into public.appointments
      (master_id, client_id, service_id, starts_at, ends_at, origin, notes)
    values
      (p_master_id, v_client, p_service_id, p_starts_at,
       p_starts_at + make_interval(mins => v_service.duration_minutes), 'client_auto_booking', p_note)
    returning id into v_id;
    return jsonb_build_object('type', 'appointment', 'id', v_id);
  end if;

  insert into public.booking_requests
    (master_id, client_id, kind, service_id, requested_starts_at, requested_ends_at,
     expires_at, client_note)
  values
    (p_master_id, v_client, 'new', p_service_id, p_starts_at,
     p_starts_at + make_interval(mins => v_service.duration_minutes),
     least(now() + make_interval(hours => v_master.request_hold_hours), p_starts_at),
     p_note)
  returning id into v_id;
  return jsonb_build_object('type', 'request', 'id', v_id);
end $$;

-- Client: ask to move one of their upcoming visits. Always needs approval.
create function public.request_appointment_change(
  p_appointment_id uuid,
  p_new_starts_at  timestamptz,
  p_note           text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_appt     public.appointments;
  v_master   public.masters;
  v_minutes  int;
  v_id       uuid;
begin
  select a.* into v_appt from public.appointments a
    join public.clients c on c.id = a.client_id
   where a.id = p_appointment_id and c.user_id = auth.uid() and c.status = 'active';
  if not found then
    raise exception 'Appointment not found' using errcode = '42501';
  end if;
  if v_appt.status <> 'confirmed' or v_appt.starts_at <= now() then
    raise exception 'Only upcoming confirmed appointments can be moved' using errcode = '22023';
  end if;

  select * into v_master from public.masters where id = v_appt.master_id;
  v_minutes := extract(epoch from (v_appt.ends_at - v_appt.starts_at))::int / 60;

  perform private.lock_master_calendar(v_appt.master_id);
  perform private.expire_stale_requests(v_appt.master_id);

  if exists (select 1 from public.booking_requests
              where appointment_id = p_appointment_id and status = 'pending') then
    raise exception 'This appointment already has a pending move request' using errcode = '23505';
  end if;
  if not private.is_slot_bookable(v_appt.master_id, p_new_starts_at, v_minutes, p_appointment_id) then
    raise exception 'This time is not available' using errcode = '23P01', hint = 'slot_unavailable';
  end if;

  insert into public.booking_requests
    (master_id, client_id, kind, appointment_id, service_id,
     requested_starts_at, requested_ends_at, original_starts_at, original_ends_at,
     expires_at, client_note)
  values
    (v_appt.master_id, v_appt.client_id, 'change', p_appointment_id, v_appt.service_id,
     p_new_starts_at, p_new_starts_at + make_interval(mins => v_minutes),
     v_appt.starts_at, v_appt.ends_at,
     least(now() + make_interval(hours => v_master.request_hold_hours), p_new_starts_at, v_appt.starts_at),
     p_note)
  returning id into v_id;
  return v_id;
end $$;

-- Client: withdraw their own pending request.
create function public.withdraw_booking_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_requests
     set status = 'withdrawn', decided_at = now(), decided_by = auth.uid()
   where id = p_request_id
     and status = 'pending'
     and client_id in (select private.current_client_ids());
  if not found then
    raise exception 'No pending request found' using errcode = '22023';
  end if;
end $$;

-- Client: mark notices as read ("Got it"). Empty list = all of them.
create function public.mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  update public.client_notifications
     set read_at = now()
   where read_at is null
     and client_id in (select private.current_client_ids())
     and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- =============================================================================
-- Master decisions
-- =============================================================================

-- Approve: a new request becomes a confirmed visit; a move request moves the
-- visit. One transaction.
create function public.approve_booking_request(p_request_id uuid, p_note text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_req   public.booking_requests;
  v_appt  uuid;
begin
  -- Calendar lock first (same order as the booking functions), then the row.
  perform private.lock_master_calendar(private.current_master_id());
  select * into v_req from public.booking_requests
   where id = p_request_id and master_id = private.current_master_id()
   for update;
  if not found then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' or v_req.expires_at <= now() then
    raise exception 'Request is no longer pending' using errcode = '22023';
  end if;

  -- Release the hold first, then place the visit in that time.
  update public.booking_requests
     set status = 'approved', decided_at = now(), decided_by = auth.uid(), master_note = p_note
   where id = p_request_id;

  if v_req.kind = 'new' then
    insert into public.appointments
      (master_id, client_id, service_id, starts_at, ends_at, origin, notes)
    values
      (v_req.master_id, v_req.client_id, v_req.service_id,
       v_req.requested_starts_at, v_req.requested_ends_at, 'request_approval', v_req.client_note)
    returning id into v_appt;
  else
    update public.appointments
       set starts_at = v_req.requested_starts_at, ends_at = v_req.requested_ends_at
     where id = v_req.appointment_id and status = 'confirmed'
    returning id into v_appt;
    if v_appt is null then
      raise exception 'The appointment can no longer be moved' using errcode = '22023';
    end if;
  end if;

  update public.booking_requests set resulting_appointment_id = v_appt where id = p_request_id;
  return v_appt;
end $$;

create function public.reject_booking_request(p_request_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_requests
     set status = 'rejected', decided_at = now(), decided_by = auth.uid(), master_note = p_note
   where id = p_request_id
     and status = 'pending'
     and master_id = private.current_master_id();
  if not found then
    raise exception 'No pending request found' using errcode = '22023';
  end if;
end $$;

-- Master: tidy up expired requests (also done before every booking).
create function public.expire_my_stale_requests() returns void
language plpgsql security definer set search_path = '' as $$
declare v_master uuid := private.current_master_id();
begin
  if v_master is not null then
    perform private.expire_stale_requests(v_master);
  end if;
end $$;

-- =============================================================================
-- Function privileges: nothing is callable by default, then grant what the
-- app needs to logged-in users. Each function checks who is calling.
-- =============================================================================
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;

grant execute on function private.current_master_id()          to authenticated;
grant execute on function private.current_client_ids()         to authenticated;
grant execute on function private.current_client_master_ids()  to authenticated;

grant execute on function public.get_available_slots(uuid, date, date, uuid, uuid)   to authenticated;
grant execute on function public.create_client_invite(uuid, int)                     to authenticated;
grant execute on function public.get_invite_info(text)                               to anon, authenticated;
grant execute on function public.accept_client_invite(text)                          to authenticated;
grant execute on function public.update_my_client_info(uuid, text, date, text)       to authenticated;
grant execute on function public.request_booking(uuid, uuid, timestamptz, text)      to authenticated;
grant execute on function public.request_appointment_change(uuid, timestamptz, text) to authenticated;
grant execute on function public.withdraw_booking_request(uuid)                      to authenticated;
grant execute on function public.mark_notifications_read(uuid[])                     to authenticated;
grant execute on function public.approve_booking_request(uuid, text)                 to authenticated;
grant execute on function public.reject_booking_request(uuid, text)                  to authenticated;
grant execute on function public.expire_my_stale_requests()                          to authenticated;
