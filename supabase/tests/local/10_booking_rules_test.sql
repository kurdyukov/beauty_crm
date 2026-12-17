\set ON_ERROR_STOP 1
\set QUIET 1
-- helpers (as postgres)
create schema if not exists t;
grant usage on schema t to authenticated, anon;
create or replace function t.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'EXPECTED ERROR but succeeded: %', p_label;
exception when others then
  if sqlerrm like 'EXPECTED ERROR%' then raise; end if;
  raise notice 'ok (blocked as expected) %: %', p_label, sqlerrm;
end $$;
grant execute on function t.expect_error(text,text) to authenticated, anon;
create or replace function t.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok,false) then raise exception 'CHECK FAILED: %', p_label; end if;
  raise notice 'ok %', p_label;
end $$;
grant execute on function t.check(boolean,text) to authenticated, anon;
create table t.ids (k text primary key, v text);
grant all on t.ids to authenticated, anon;
create function t.id(p_k text) returns uuid language sql stable as $$ select v::uuid from t.ids where k = p_k $$;
grant execute on function t.id(text) to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','masterA@x','{"full_name":"Майстер А","locale":"uk"}'),
 ('aaaaaaaa-0000-0000-0000-000000000002','masterB@x','{"locale":"cs"}'),
 ('cccccccc-0000-0000-0000-000000000001','client1@x','{}'),
 ('cccccccc-0000-0000-0000-000000000002','client2@x','{"locale":"xx"}');
select t.check((select count(*) from public.profiles)=4, 'profiles auto-created on sign-up');
select t.check((select locale from public.profiles where user_id='aaaaaaaa-0000-0000-0000-000000000002')='cs', 'sign-up language kept');
select t.check((select locale from public.profiles where user_id='cccccccc-0000-0000-0000-000000000002')='uk', 'unknown language falls back to Ukrainian');

-- ===== Master A sets up the workspace
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
insert into public.masters (user_id, display_name, max_booking_horizon_days, min_booking_notice_minutes, buffer_minutes)
  values (auth.uid(), 'Master A', 365, 0, 0);
select t.check((select default_locale='uk' and currency='CZK' and timezone='Europe/Prague' from public.masters), 'workspace defaults: uk, CZK, Prague');
select t.expect_error($$insert into public.masters (user_id, display_name) values ('aaaaaaaa-0000-0000-0000-000000000002','fake')$$, 'create a workspace for someone else');
insert into public.availability_rules (master_id, weekday, start_time, end_time)
  select private.current_master_id(), d, '08:00', '20:00' from generate_series(1,7) d;
insert into public.services (master_id, name, zone, kind, duration_minutes, price, deposit_amount,
                             correction_weeks_min, correction_weeks_max, correction_price, refresh_months_min, refresh_months_max)
  values (private.current_master_id(), 'Пудрові брови', 'brows', 'primary', 150, 4500, 1000, 4, 8, 1500, 12, 18);
insert into public.services (master_id, name, zone, kind, duration_minutes, price)
  values (private.current_master_id(), 'Корекція брів', 'brows', 'correction', 120, 2500);
insert into public.services (master_id, name, zone, kind, duration_minutes, price, online_booking)
  values (private.current_master_id(), 'Видалення', 'other', 'removal', 60, 1500, false);
select t.expect_error($$insert into public.services (master_id, name, duration_minutes, price, deposit_amount) values (private.current_master_id(), 'Bad', 60, 100, 200)$$, 'deposit above price');
select t.expect_error($$insert into public.services (master_id, name, duration_minutes, correction_weeks_min, correction_weeks_max) values (private.current_master_id(), 'Bad', 60, 8, 4)$$, 'correction window upside down');
select t.expect_error($$delete from public.services$$, 'master deletes a service (archive instead)');
insert into public.clients (master_id, first_name, last_name, email) values (private.current_master_id(), 'Client', 'One', 'client1@x');
insert into public.clients (master_id, first_name, last_name, email) values (private.current_master_id(), 'Client', 'Two', 'client2@x');
select t.expect_error($$insert into public.clients (master_id, first_name, email) values (private.current_master_id(), 'Dup', 'CLIENT1@x')$$, 'duplicate email in one workspace');
select t.expect_error($$update public.clients set user_id = 'cccccccc-0000-0000-0000-000000000001'$$, 'master links an arbitrary login to a card');
insert into t.ids select 'inv1', public.create_client_invite((select id from public.clients where full_name='Client One'));
insert into t.ids select 'inv2', public.create_client_invite((select id from public.clients where full_name='Client Two'));
insert into t.ids select 'masterA', private.current_master_id()::text;
insert into t.ids select 'brows', id::text from public.services where kind='primary';
insert into t.ids select 'corr', id::text from public.services where kind='correction';
insert into t.ids select 'removal', id::text from public.services where kind='removal';
insert into public.client_notes (master_id, client_id, body) select master_id, id, 'Sensitive skin' from public.clients where full_name='Client One';

-- ===== Master B
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000002',false);
insert into public.masters (user_id, display_name) values (auth.uid(), 'Master B');
select t.check((select count(*) from public.clients)=0, 'master B sees none of A''s clients');
select t.check((select count(*) from public.services)=0, 'master B sees none of A''s services');
select t.check((select count(*) from public.availability_rules)=0, 'master B sees none of A''s hours');
select t.expect_error($$select public.create_client_invite((select id from public.clients limit 1))$$, 'B invites into A''s workspace');
select t.expect_error($$insert into public.appointments (master_id, client_id, starts_at, ends_at) values (t.id('masterA'), (select id from public.clients limit 1), now(), now()+interval '1h')$$, 'B books in A''s workspace');

-- ===== Invite page (logged out) and accepting
reset role; set role anon;
select set_config('request.jwt.claim.sub','',false);
select t.check((select master_name from public.get_invite_info((select v from t.ids where k='inv1')))='Master A', 'invite page shows the master');
select t.check(not exists (select 1 from public.get_invite_info('wrong')), 'wrong token shows nothing');
reset role; set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select t.expect_error($$select public.accept_client_invite('wrong-token')$$, 'bad invite token');
select public.accept_client_invite((select v from t.ids where k='inv1'));
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select t.expect_error($$select public.accept_client_invite((select v from t.ids where k='inv1'))$$, 'reuse of an accepted invite');
select public.accept_client_invite((select v from t.ids where k='inv2'));

-- ===== Client 1
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select t.check((select count(*) from public.masters)=1, 'client sees only their master');
select t.check((select count(*) from public.clients)=1, 'client sees only own card');
select t.check((select count(*) from public.client_notes)=0, 'client cannot read private notes');
select t.check((select count(*) from public.services)=3, 'client reads the catalog');
select t.check((select count(*) from public.availability_rules)=0, 'client cannot read raw working hours');
select public.update_my_client_info((select id from public.clients), '+420 777 000 111', date '1990-05-01', '@client1');
select t.check((select phone='+420 777 000 111' and instagram='client1' from public.clients), 'client edits own contact fields, Instagram kept as the bare handle');
update public.clients set first_name='Hacker';
select t.check((select full_name from public.clients)='Client One', 'client cannot edit own card directly');
select t.check((select count(*) from public.get_available_slots(t.id('masterA'), date '2027-01-11', date '2027-01-11', t.id('brows')))=20, '20 starts for a 2.5 h service (08:00 to 17:30, every 30 min)');
select t.expect_error($$select * from public.get_available_slots(t.id('masterA'), date '2027-01-11', date '2027-01-11')$$, 'slots without a service');
select t.expect_error($$select * from public.get_available_slots('00000000-0000-0000-0000-000000000000', date '2027-01-11', date '2027-01-11', t.id('brows'))$$, 'slots of a master you are not a client of');
select t.expect_error($$select public.request_booking(t.id('masterA'), t.id('removal'), '2027-01-11 10:00 Europe/Prague')$$, 'service closed for online booking');
select t.check((select public.request_booking(t.id('masterA'), t.id('brows'), '2027-01-11 10:00 Europe/Prague') ->> 'type') = 'request', 'manual mode creates a pending request');
select t.check((select expires_at - created_at = interval '24 hours' and requested_ends_at - requested_starts_at = interval '150 minutes' from public.booking_requests), 'hold lasts 24 hours, length from the service');
select t.expect_error($$insert into public.appointments (master_id, client_id, starts_at, ends_at) select master_id, id, now(), now()+interval '1h' from public.clients$$, 'client creates an appointment directly');

-- ===== Client 2 tries an overlapping time
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select t.expect_error($$select public.request_booking(t.id('masterA'), t.id('brows'), '2027-01-11 12:00 Europe/Prague')$$, 'overlapping a held slot');
select t.check((select count(*) from public.booking_requests)=0, 'client 2 cannot see client 1''s request');

-- ===== Master A approves
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select t.expect_error($$insert into public.appointments (master_id, client_id, starts_at, ends_at) select master_id, id, '2027-01-11 12:00 Europe/Prague', '2027-01-11 13:00 Europe/Prague' from public.clients where full_name='Client Two'$$, 'master places a visit on a held slot');
select t.check(public.approve_booking_request((select id from public.booking_requests)) is not null, 'master approves the request');
select t.check((select zone='brows' and kind='primary' and price=4500 and deposit_amount=1000 and origin='request_approval' from public.appointments), 'visit copies zone, kind, price and deposit from the service');
select t.expect_error($$insert into public.appointments (master_id, client_id, starts_at, ends_at) select master_id, id, '2027-01-11 12:00 Europe/Prague', '2027-01-11 13:00 Europe/Prague' from public.clients where full_name='Client Two'$$, 'double booking');
insert into public.appointment_private_notes (master_id, appointment_id, body) select master_id, id, 'Asymmetric brows' from public.appointments;
insert into public.blocked_periods (master_id, starts_at, ends_at, reason) values (private.current_master_id(), '2027-01-11 15:00 Europe/Prague', '2027-01-11 17:00 Europe/Prague', 'Dentist');

-- Correction booked by the master, linked to the primary: takes the primary's correction price
insert into public.appointments (master_id, client_id, service_id, starts_at, ends_at, corrects_appointment_id)
  select a.master_id, a.client_id, t.id('corr'), '2027-02-15 10:00 Europe/Prague', '2027-02-15 12:00 Europe/Prague', a.id from public.appointments a;
select t.check((select price=1500 and kind='correction' and deposit_amount=0 from public.appointments where kind='correction'), 'correction priced from the primary''s correction price');
insert into public.appointments (master_id, client_id, service_id, starts_at, ends_at, price, deposit_amount)
  select master_id, id, t.id('brows'), '2027-03-01 10:00 Europe/Prague', '2027-03-01 12:30 Europe/Prague', 3900, 0 from public.clients where full_name='Client Two';
select t.check((select price=3900 and deposit_amount=0 from public.appointments where starts_at='2027-03-01 10:00 Europe/Prague'), 'master can set another price and no deposit');
update public.appointments set service_id = t.id('corr') where starts_at='2027-03-01 10:00 Europe/Prague';
select t.check((select kind='correction' and price=2500 from public.appointments where starts_at='2027-03-01 10:00 Europe/Prague'), 'changing the service refreshes kind and price');
update public.appointments set status='cancelled' where starts_at='2027-03-01 10:00 Europe/Prague';

-- ===== Client 1 asks to move the visit 30 min later (overlaps itself)
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select t.check((select count(*) from public.appointment_private_notes)=0, 'client cannot read private visit notes');
select t.expect_error($$select public.request_appointment_change((select id from public.appointments where kind='primary'), '2027-01-11 13:30 Europe/Prague')$$, 'move into time off');
select public.request_appointment_change((select id from public.appointments where kind='primary'), '2027-01-11 10:30 Europe/Prague');
select t.expect_error($$select public.request_appointment_change((select id from public.appointments where kind='primary'), '2027-01-11 08:00 Europe/Prague')$$, 'second pending move for the same visit');
select t.check((select starts_at from public.appointments where kind='primary') = '2027-01-11 10:00 Europe/Prague', 'visit unchanged while the move is pending');

select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select public.approve_booking_request((select id from public.booking_requests where kind='change'));
select t.check((select starts_at from public.appointments where kind='primary') = '2027-01-11 10:30 Europe/Prague', 'visit moved after approval');
select t.check((select count(*) from public.client_notifications)=0, 'no notice for the client''s own approved move');

-- ===== Master moves a visit: the client gets a notice
update public.appointments set starts_at='2027-02-16 10:00 Europe/Prague', ends_at='2027-02-16 12:00 Europe/Prague' where kind='correction' and status='confirmed';
update public.appointments set starts_at='2027-02-17 10:00 Europe/Prague', ends_at='2027-02-17 12:00 Europe/Prague' where kind='correction' and status='confirmed';
select t.check((select count(*)=1 and min(old_starts_at)='2027-02-15 10:00 Europe/Prague' and min(new_starts_at)='2027-02-17 10:00 Europe/Prague' from public.client_notifications), 'moved twice: one notice from the original to the latest time');
update public.appointments set starts_at='2027-02-15 10:00 Europe/Prague', ends_at='2027-02-15 12:00 Europe/Prague' where kind='correction' and status='confirmed';
select t.check((select count(*)=0 from public.client_notifications), 'moved back: notice gone');
update public.appointments set starts_at='2027-02-18 10:00 Europe/Prague', ends_at='2027-02-18 12:00 Europe/Prague' where kind='correction' and status='confirmed';
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select t.check((select count(*)=1 from public.client_notifications), 'client sees the notice');
select t.check(public.mark_notifications_read()=1, 'client marks it read');

-- ===== Automatic mode with buffer
reset role;
update public.masters set booking_mode='automatic', buffer_minutes=15 where id=t.id('masterA');
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select t.expect_error($$select public.request_booking(t.id('masterA'), t.id('corr'), '2027-01-11 13:00 Europe/Prague')$$, 'inside the buffer after a visit (ends 13:00)');
select t.check((select public.request_booking(t.id('masterA'), t.id('corr'), '2027-01-11 17:30 Europe/Prague') ->> 'type')='appointment', 'automatic mode confirms at once');
select t.check((select count(*) from public.appointments where status='confirmed')=1, 'client 2 sees only their own visit');

-- ===== Expiry releases the slot
reset role;
update public.masters set booking_mode='manual' where id=t.id('masterA');
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select public.request_booking(t.id('masterA'), t.id('brows'), '2027-01-12 09:00 Europe/Prague');
reset role;
update public.booking_requests set expires_at = now() - interval '1 minute', created_at = now() - interval '25 hours' where requested_starts_at = '2027-01-12 09:00 Europe/Prague';
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select public.request_booking(t.id('masterA'), t.id('brows'), '2027-01-12 09:00 Europe/Prague');
reset role;
select t.check((select status from public.booking_requests where client_id=(select id from public.clients where full_name='Client One') and requested_starts_at='2027-01-12 09:00 Europe/Prague')='expired', 'stale hold expired and the slot rebooked');

-- ===== Withdraw; cancelling closes a move request; late client cancellation
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select public.withdraw_booking_request((select id from public.booking_requests where status='pending'));
select public.request_appointment_change((select id from public.appointments where status='confirmed'), '2027-01-13 09:00 Europe/Prague');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
update public.appointments set status='cancelled', cancelled_by='client', is_late_cancellation=true, cancellation_reason='Sick'
 where client_id=(select id from public.clients where full_name='Client Two') and status='confirmed';
select t.check((select status from public.booking_requests where kind='change' and client_id=(select id from public.clients where full_name='Client Two'))='rejected', 'cancelling a visit closes its move request');
select t.check((select cancelled_at is not null and cancelled_by='client' and is_late_cancellation from public.appointments where cancellation_reason='Sick'), 'late client cancellation stamped');
select t.check((select not is_late_cancellation and cancelled_by='master' from public.appointments where starts_at='2027-03-01 10:00 Europe/Prague'), 'master cancellation is never late');
select t.expect_error($$delete from public.appointments$$, 'master deletes visit history');

-- ===== Visit without a client card
insert into public.appointments (master_id, service_id, starts_at, ends_at, guest_name)
  values (private.current_master_id(), t.id('brows'), '2027-06-07 10:00 Europe/Prague', '2027-06-07 12:30 Europe/Prague', 'Walk-in');
select t.check((select client_id is null and price is not null and zone='brows' from public.appointments where guest_name='Walk-in'), 'visit without a client is saved and filled from the service');
select t.expect_error($$insert into public.appointments (master_id, starts_at, ends_at) values (private.current_master_id(), '2027-06-07 11:00 Europe/Prague', '2027-06-07 11:30 Europe/Prague')$$, 'visit without a client still cannot overlap');
select t.expect_error($$update public.appointments set client_id=(select id from public.clients where full_name='Client One') where guest_name='Walk-in'$$, 'client linked while the guest name is kept');
update public.appointments set client_id=(select id from public.clients where full_name='Client One'), guest_name=null where guest_name='Walk-in';
select t.check((select count(*) from public.appointments where starts_at='2027-06-07 10:00 Europe/Prague' and client_id is not null)=1, 'client linked to a visit later');
update public.appointments set starts_at='2027-06-08 10:00 Europe/Prague', ends_at='2027-06-08 12:30 Europe/Prague' where starts_at='2027-06-07 10:00 Europe/Prague';
insert into public.appointments (master_id, starts_at, ends_at) values (private.current_master_id(), '2027-06-09 10:00 Europe/Prague', '2027-06-09 11:00 Europe/Prague');
update public.appointments set starts_at='2027-06-09 15:00 Europe/Prague', ends_at='2027-06-09 16:00 Europe/Prague' where starts_at='2027-06-09 10:00 Europe/Prague';
select t.check((select count(*) from public.client_notifications where appointment_id=(select id from public.appointments where starts_at='2027-06-09 15:00 Europe/Prague'))=0, 'moving a visit without a client sends no notice');
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000002',false);
select t.check((select count(*) from public.appointments where client_id is null)=0, 'clients never see visits without a client');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);

-- ===== Client names, Instagram, procedure records
select t.check((select full_name from public.clients where email='client1@x')='Client One', 'full name built from first and last name');
insert into public.clients (master_id, instagram) values (private.current_master_id(), 'olena.brows');
select t.check((select full_name from public.clients where instagram='olena.brows')='@olena.brows', 'Instagram-only card shows the handle');
select t.expect_error($$insert into public.clients (master_id, phone) values (private.current_master_id(), '+420')$$, 'card without a name or Instagram');
select t.expect_error($$insert into public.clients (master_id, first_name, instagram) values (private.current_master_id(), 'Twin', 'olena.brows')$$, 'same Instagram twice in one workspace');
select t.expect_error($$insert into public.clients (master_id, instagram) values (private.current_master_id(), '@Bad Handle')$$, 'Instagram stored with @ or spaces');
select t.expect_error($$insert into public.clients (master_id, first_name, full_name) values (private.current_master_id(), 'X', 'Y')$$, 'full name written directly');
insert into public.procedure_records (master_id, client_id, performed_on, zone, technique, needle, voltage)
  select master_id, id, '2027-06-07', 'brows', 'Powder', '1RL 0.30', '7.5 V' from public.clients where instagram='olena.brows';
insert into public.procedure_pigments (master_id, record_id, position, brand, color_name, batch_number)
  select master_id, id, 0, 'Perma Blend', 'Mocha', 'B123' from public.procedure_records;
select t.check((select count(*) from public.procedure_pigments p join public.procedure_records r on r.id=p.record_id where r.needle='1RL 0.30')=1, 'procedure saved with pigment, needle and voltage');
select t.expect_error($$insert into public.procedure_pigments (master_id, record_id) select master_id, id from public.procedure_records$$, 'pigment with neither brand nor colour');
-- Reminders
insert into public.procedure_records (master_id, client_id, performed_on, zone, correction_weeks_min, correction_weeks_max, refresh_months_min, refresh_months_max)
  select master_id, id, current_date - 40, 'lips', 4, 8, 12, 18 from public.clients where full_name='Client Two';
insert into public.procedure_records (master_id, client_id, performed_on, zone, correction_weeks_min, correction_weeks_max)
  select master_id, id, current_date - 100, 'eyes', 4, 8 from public.clients where full_name='Client One';
select t.expect_error($$insert into public.procedure_records (master_id, client_id, performed_on, zone, correction_weeks_min, correction_weeks_max) select master_id, id, current_date, 'brows', 8, 4 from public.clients where full_name='Client One'$$, 'correction window upside down');
select t.check((select status from public.procedure_reminders where zone='lips' and kind='correction')='due', 'correction due 4-8 weeks after');
select t.check((select status from public.procedure_reminders where zone='lips' and kind='refresh')='upcoming', 'refresh not yet due');
select t.check((select status from public.procedure_reminders where zone='eyes')='overdue', 'correction past its window is overdue');
insert into public.appointments (master_id, client_id, zone, kind, starts_at, ends_at)
  select master_id, id, 'lips', 'correction', '2027-08-02 10:00 Europe/Prague', '2027-08-02 11:30 Europe/Prague' from public.clients where full_name='Client Two';
select t.check((select status='booked' and visit_id is not null from public.procedure_reminders where zone='lips' and kind='correction'), 'booking the correction marks the reminder booked');
select t.check((select status from public.procedure_reminders where zone='lips' and kind='refresh')='upcoming', 'a correction visit does not count as the refresh');
update public.appointments set status='cancelled', cancelled_by='master' where zone='lips' and kind='correction';
select t.check((select status from public.procedure_reminders where zone='lips' and kind='correction')='due', 'cancelling the correction brings the reminder back');
insert into public.procedure_records (master_id, client_id, performed_on, zone, refresh_months_min, refresh_months_max)
  select master_id, id, current_date - 1, 'lips', 12, 18 from public.clients where full_name='Client Two';
select t.check((select count(*) from public.procedure_reminders where zone='lips' and status='done')=2 and (select count(*) from public.procedure_reminders where zone='lips' and status='upcoming')=1, 'a later record closes the earlier reminders and carries its own');
-- Photos
insert into public.procedure_photos (master_id, client_id, record_id, kind, storage_path, thumb_path)
  select r.master_id, r.client_id, r.id, 'before', r.master_id || '/' || r.client_id || '/' || r.id || '/a.webp', r.master_id || '/' || r.client_id || '/' || r.id || '/a_thumb.webp'
    from public.procedure_records r where r.needle='1RL 0.30';
select t.check((select count(*) from public.procedure_photos)=1, 'master adds a before photo');
select t.expect_error($$insert into public.procedure_photos (master_id, client_id, record_id, kind, storage_path, thumb_path) select r.master_id, r.client_id, r.id, 'after', 'someone-else/x.webp', 'someone-else/x_thumb.webp' from public.procedure_records r where r.needle='1RL 0.30'$$, 'photo file outside the master''s folder');
select t.expect_error($$insert into public.procedure_photos (master_id, client_id, record_id, kind, storage_path, thumb_path) select r.master_id, (select id from public.clients where full_name='Client One'), r.id, 'after', r.master_id || '/b.webp', r.master_id || '/b_thumb.webp' from public.procedure_records r where r.needle='1RL 0.30'$$, 'photo of one client on another client''s procedure');
update public.clients set photo_consent_at = now() where instagram='olena.brows';
select t.check((select photo_consent_at is not null from public.clients where instagram='olena.brows'), 'photo consent recorded');
set role authenticated;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000001',false);
select t.check((select count(*) from public.procedure_records)=0 and (select count(*) from public.procedure_pigments)=0 and (select count(*) from public.procedure_reminders)=0 and (select count(*) from public.procedure_photos)=0, 'clients never see procedure records, reminders or photos');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000002',false);
select t.check((select count(*) from public.procedure_records)=0 and (select count(*) from public.procedure_reminders)=0 and (select count(*) from public.procedure_photos)=0, 'another master sees no procedure records, reminders or photos');
select t.expect_error($$insert into public.procedure_records (master_id, client_id, performed_on, zone) select r.master_id, r.client_id, current_date, 'lips' from (select 'x' as d) z cross join lateral (select (select id from public.masters where user_id='aaaaaaaa-0000-0000-0000-000000000001') master_id, null::uuid client_id) r$$, 'another master writes a record into A''s workspace');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);

-- ===== DST: 2027-03-28 clocks go forward in Prague
select t.check((select min(starts_at) from public.get_available_slots(private.current_master_id(), date '2027-03-28', date '2027-03-28', t.id('brows'))) = '2027-03-28 06:00+00', 'DST day: 08:00 Prague = 06:00 UTC');
select t.check((select min(starts_at) from public.get_available_slots(private.current_master_id(), date '2027-03-27', date '2027-03-27', t.id('brows'))) = '2027-03-27 07:00+00', 'day before DST: 08:00 Prague = 07:00 UTC');

-- ===== Logged out
reset role;
set role anon;
select t.expect_error($$select * from public.clients$$, 'logged-out read');
select t.expect_error($$select * from public.get_available_slots('00000000-0000-0000-0000-000000000000', current_date, current_date)$$, 'logged-out slots');
reset role;
\echo ALL TESTS PASSED
