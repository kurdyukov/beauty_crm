-- =============================================================================
-- 1. Client card: Instagram first, then first name and last name.
--    full_name becomes a generated column, so everything that shows or
--    searches a client keeps working: "First Last", or "@handle" when the
--    master only knows the Instagram profile.
-- 2. Procedure records: what was done, per zone, with pigments and colours,
--    needle and voltage. Master only; clients never see them.
-- =============================================================================

-- ----------------------------------------------------------------- 1. names
alter table public.clients
  add column first_name text check (first_name is null or length(trim(first_name)) > 0),
  add column last_name  text check (last_name  is null or length(trim(last_name))  > 0);

-- Existing cards: the first word is the first name, the rest the last name.
update public.clients
   set first_name = split_part(trim(full_name), ' ', 1),
       last_name  = nullif(trim(substr(trim(full_name), length(split_part(trim(full_name), ' ', 1)) + 1)), '');

-- Instagram is kept as the bare handle: no @, no link.
update public.clients
   set instagram = nullif(lower(regexp_replace(trim(instagram), '^(https?://)?(www\.)?(instagram\.com/)?@?([^/?#]*).*$', '\4')), '')
 where instagram is not null;
-- Anything that is still not a valid handle cannot be an Instagram profile.
update public.clients set instagram = null where instagram !~ '^[a-z0-9._]{1,30}$';

drop index if exists public.clients_master_name_idx;
alter table public.clients drop column full_name;
alter table public.clients
  add column full_name text generated always as (
    coalesce(
      nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), ''),
      '@' || instagram
    )
  ) stored,
  add constraint clients_name_or_instagram
    check (first_name is not null or last_name is not null or instagram is not null),
  add constraint clients_instagram_handle
    check (instagram is null or instagram ~ '^[a-z0-9._]{1,30}$');

create index clients_master_name_idx on public.clients (master_id, lower(full_name));
create unique index clients_master_instagram_key on public.clients (master_id, instagram)
  where instagram is not null;

-- The column grants on the old full_name went with it.
grant insert (first_name, last_name) on public.clients to authenticated;
grant update (first_name, last_name) on public.clients to authenticated;

-- A client editing their own card in the portal: same handle rule.
create or replace function public.update_my_client_info(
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
         instagram  = nullif(lower(regexp_replace(trim(coalesce(p_instagram, '')),
                        '^(https?://)?(www\.)?(instagram\.com/)?@?([^/?#]*).*$', '\4')), '')
   where id = p_client_id and user_id = auth.uid();
  if not found then
    raise exception 'Client card not found' using errcode = '42501';
  end if;
end $$;

-- ------------------------------------------------------- 2. procedure records
create table public.procedure_records (
  id              uuid primary key default gen_random_uuid(),
  master_id       uuid not null references public.masters (id) on delete cascade,
  client_id       uuid not null,
  appointment_id  uuid,
  performed_on    date not null,
  zone            public.treatment_zone not null,
  technique       text check (char_length(technique) <= 200),
  needle          text check (char_length(needle) <= 200),   -- e.g. "1RL 0.30", "nano 0.18"
  voltage         text check (char_length(voltage) <= 50),   -- e.g. "7.5 V", "7–8 V"
  notes           text check (char_length(notes) <= 4000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (master_id, id),
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete cascade,
  foreign key (master_id, appointment_id) references public.appointments (master_id, id) on delete set null (appointment_id),
  unique (appointment_id, zone)
);
create index procedure_records_client_idx on public.procedure_records (client_id, performed_on desc);
create trigger procedure_records_updated_at before update on public.procedure_records
  for each row execute function private.set_updated_at();
comment on table public.procedure_records is 'What was done in a procedure, one row per zone. Master only.';

create table public.procedure_pigments (
  id            uuid primary key default gen_random_uuid(),
  master_id     uuid not null,
  record_id     uuid not null,
  position      smallint not null default 0,
  brand         text check (char_length(brand) <= 120),
  color_name    text check (char_length(color_name) <= 120),
  batch_number  text check (char_length(batch_number) <= 120),
  mix_ratio     text check (char_length(mix_ratio) <= 50),
  foreign key (master_id, record_id) references public.procedure_records (master_id, id) on delete cascade,
  check (brand is not null or color_name is not null)
);
create index procedure_pigments_record_idx on public.procedure_pigments (record_id, position);
comment on table public.procedure_pigments is 'Pigments used in a procedure. Batch numbers let the master trace a recalled batch.';

alter table public.procedure_records  enable row level security;
alter table public.procedure_pigments enable row level security;

create policy procedure_records_master_all on public.procedure_records for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
create policy procedure_pigments_master_all on public.procedure_pigments for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));

grant select, insert, update, delete on public.procedure_records  to authenticated;
grant select, insert, update, delete on public.procedure_pigments to authenticated;
grant all on public.procedure_records, public.procedure_pigments to service_role;
