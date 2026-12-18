-- =============================================================================
-- Before / after photos of procedures. Master only: clients don't see them.
-- Files live in the private Storage bucket "client-photos" under
--   <master_id>/<client_id>/<record_id>/<uuid>.webp   (and a _thumb twin)
-- and are read through short-lived signed URLs. The phone shrinks each photo
-- to about 1600 px / 250 KB before upload, plus a small thumbnail.
-- =============================================================================

-- Consent to take and keep photos (GDPR: photos of a face are personal data).
alter table public.clients add column photo_consent_at timestamptz;
grant update (photo_consent_at) on public.clients to authenticated;
grant insert (photo_consent_at) on public.clients to authenticated;

create type public.photo_kind as enum ('before', 'after', 'healed');

create table public.procedure_photos (
  id            uuid primary key default gen_random_uuid(),
  master_id     uuid not null,
  client_id     uuid not null,
  record_id     uuid not null,
  kind          public.photo_kind not null,
  storage_path  text not null unique,
  thumb_path    text not null unique,
  width         int  check (width  between 1 and 10000),
  height        int  check (height between 1 and 10000),
  bytes         int  check (bytes  between 1 and 5000000),
  created_at    timestamptz not null default now(),
  foreign key (master_id, record_id) references public.procedure_records (master_id, id) on delete cascade,
  foreign key (master_id, client_id) references public.clients (master_id, id) on delete cascade,
  -- Files must sit in the master's own folder.
  check (storage_path like master_id::text || '/%' and thumb_path like master_id::text || '/%')
);
create index procedure_photos_record_idx on public.procedure_photos (record_id, kind, created_at);
create index procedure_photos_client_idx on public.procedure_photos (client_id, created_at desc);
comment on table public.procedure_photos is 'Before / after / healed photos of a procedure. Master only.';

-- A photo belongs to the same client as its procedure.
create function private.check_photo_client() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.procedure_records r where r.id = new.record_id and r.client_id = new.client_id) then
    raise exception 'Photo and procedure belong to different clients' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger procedure_photos_client before insert or update on public.procedure_photos
  for each row execute function private.check_photo_client();

alter table public.procedure_photos enable row level security;
create policy procedure_photos_master_all on public.procedure_photos for all to authenticated
  using (master_id = (select private.current_master_id()))
  with check (master_id = (select private.current_master_id()));
grant select, insert, delete on public.procedure_photos to authenticated;
grant update (kind) on public.procedure_photos to authenticated;
grant all on public.procedure_photos to service_role;

-- Storage: a private bucket, and only the owning master may touch files in
-- their own folder. (Skipped where there is no Storage, e.g. the local tests.)
do $storage$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'No storage schema: bucket and policies skipped';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('client-photos', 'client-photos', false, 2097152, array['image/webp', 'image/jpeg'])
  on conflict (id) do update
    set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "client-photos: master reads own"   on storage.objects;
  drop policy if exists "client-photos: master uploads own" on storage.objects;
  drop policy if exists "client-photos: master deletes own" on storage.objects;

  create policy "client-photos: master reads own" on storage.objects for select to authenticated
    using (bucket_id = 'client-photos'
           and (storage.foldername(name))[1] = (select private.current_master_id())::text);
  create policy "client-photos: master uploads own" on storage.objects for insert to authenticated
    with check (bucket_id = 'client-photos'
                and (storage.foldername(name))[1] = (select private.current_master_id())::text);
  create policy "client-photos: master deletes own" on storage.objects for delete to authenticated
    using (bucket_id = 'client-photos'
           and (storage.foldername(name))[1] = (select private.current_master_id())::text);
end
$storage$;
