# Beauty CRM: data model (v0.1)

Postgres in Supabase. The database enforces the rules itself, so a bug in the app cannot double-book a slot or show one master's data to another.

## Conventions

| Topic | Decision |
| --- | --- |
| Tenancy | Every business table has `master_id`. A workspace is everything with that `master_id`. Children reference parents by `(master_id, id)` composite keys, so a row can never point at another master's client, service or visit. |
| Time | Moments are `timestamptz`. Working hours are local clock times read in the master's time zone (default `Europe/Prague`). |
| Language | `app_locale` = `uk`, `cs`, `en`; default `uk`. Status values are stable English codes that the app translates. Text the master types (service names, notes) is stored as written. |
| Money | `numeric(10,2)` with a `currency` (default `CZK`). Recorded, not processed. |
| Client writes | Clients only read tables. Booking, move requests, profile edits, questionnaire, consent and invite acceptance go through database functions that check every rule in one transaction. |
| History | Visits are cancelled, never deleted. Signed consents, submitted questionnaires and closed procedure records are append-only. |
| Private data | Anything a client must not see lives in its own table (RLS works per row, not per column). |

## Overview

```mermaid
erDiagram
  auth_users ||--|| profiles : has
  auth_users ||--o| masters : "owns workspace"
  auth_users ||--o{ clients : "linked after invite"
  masters ||--o{ clients : ""
  masters ||--o{ services : ""
  masters ||--o{ availability_rules : ""
  masters ||--o{ blocked_periods : ""
  masters ||--o{ appointments : ""
  clients ||--o{ client_notes : ""
  clients |o--o{ appointments : ""
  clients ||--o{ booking_requests : ""
  services |o--o{ appointments : ""
  appointments |o--o{ appointments : "correction of"
  appointments ||--o{ booking_requests : "move requests"
  appointments ||--o| procedure_records : "next"
  procedure_records ||--o{ procedure_pigments : "next"
  clients ||--o{ health_questionnaires : "next"
  clients ||--o{ consents : "next"
  clients ||--o{ client_photos : "next"
  clients ||--o{ treatment_cycles : "next"
```

## Foundation tables (first migration, in this PR)

| Table | One row is | Key columns |
| --- | --- | --- |
| `profiles` | A login's personal settings | `user_id`, `full_name`, `locale` (default `uk`). Created at sign-up. |
| `masters` | A master's workspace and booking rules | `user_id` (unique), `display_name`, `business_name`, `phone`, `address`, `instagram`, `timezone`, `default_locale`, `currency`, `booking_mode` (manual), `buffer_minutes` (15), `slot_interval_minutes` (30), `min_booking_notice_minutes` (720), `max_booking_horizon_days` (90), `request_hold_hours` (24), `late_cancel_hours` (48) |
| `clients` | A client card in one workspace (= the master-client link) | `master_id`, `user_id` (empty until the invite is accepted), `full_name`, `phone`, `email`, `birth_date`, `instagram`, `preferred_locale`, `source` (how they found the master), `status` (active, inactive), invite hash and expiry. Unique per master: login, email. |
| `client_notes` | A private master note about a client | `master_id`, `client_id`, `body` |
| `services` | A service in the catalog | `name`, `zone` (brows, lips, eyes, other), `kind` (consultation, primary, correction, refresh, removal, other), `duration_minutes`, `price`, `deposit_amount`, `correction_weeks_min` / `max` (4 / 8), `correction_price`, `refresh_months_min` / `max` (12 / 18), `online_booking` (on), `color`, `position`, `is_active`. Archived, never deleted. |
| `availability_rules` | Working hours for one weekday | `weekday` (1 = Monday), `start_time`, `end_time`, optional `valid_from` / `valid_to` |
| `blocked_periods` | Time off | `starts_at`, `ends_at`, `reason` (master only) |
| `appointments` | A visit | `client_id` (optional: a visit can have no client card, with an optional `guest_name` instead), `service_id`, `zone`, `kind` (copied from the service when booked), `starts_at`, `ends_at`, `status` (confirmed, completed, cancelled, no_show), `origin` (master, client_auto_booking, request_approval), `price`, `deposit_amount`, `corrects_appointment_id` (a correction points at its primary), `notes` (client sees), cancellation fields (`cancelled_by`, `is_late_cancellation`, `reason`) |
| `appointment_private_notes` | The master's private note on a visit | `appointment_id` (unique), `body` |
| `booking_requests` | A client's request for a new visit or to move one | `kind` (new, change), `appointment_id` (for a move), `service_id`, `requested_starts_at` / `ends_at`, `original_starts_at` / `ends_at`, `status` (pending, approved, rejected, expired, withdrawn), `expires_at`, notes, decision fields, `resulting_appointment_id` |
| `client_notifications` | Something a client should see (visit moved) | `kind`, `appointment_id`, old and new times, `read_at` |

Why `zone` and `kind` are copied onto the visit: the catalog changes over time, and the correction and refresh logic must keep working for old visits.

### Double booking

As in Trainly, all inside the database and safe under simultaneous taps:

1. Exclusion constraint: two active visits of one master never overlap.
2. Exclusion constraint: two pending requests never overlap.
3. Visits against pending requests: triggers take a per-master lock and check the other table. A move request may overlap its own visit.
4. One pending move request per visit.
5. Client bookings must also fit working hours, avoid time off, keep the buffer, and respect minimum notice and the booking horizon.

Expired holds are switched to `expired` before every check.

### Who sees what (Row Level Security)

| Table | Master | Client |
| --- | --- | --- |
| `profiles` | own row | own row |
| `masters` | own workspace | reads their master(s) while active |
| `clients` | full control of own cards (not the login link or invite fields) | own card only; edits contact fields through `update_my_client_info()` |
| `client_notes`, `appointment_private_notes` | full control | none |
| `services` | full control (no delete; archive instead) | reads their master's catalog (names of past visits included); `request_booking` accepts only active services with online booking on |
| `availability_rules`, `blocked_periods` | full control | none; sees free times only through `get_available_slots` |
| `appointments` | read, create, edit; no delete | own visits only |
| `booking_requests` | read; decide through functions | own requests only |
| `client_notifications` | read | own; mark read through a function |

### Functions

| Function | Who | What it does |
| --- | --- | --- |
| `get_available_slots(master, from, to, service?, appointment_to_move?)` | master or their client | Free start times for the service's duration |
| `create_client_invite(client, days?)` | master | One-time invite token (only a hash is stored), 14 days |
| `get_invite_info(token)` | anyone with the link | Master's and client's name for the invite page |
| `accept_client_invite(token)` | client | Links the login to the card |
| `request_booking(master, service, start, note?)` | client | Automatic mode: books. Manual: pending request that holds the slot. |
| `request_appointment_change(appointment, new_start, note?)` | client | Pending move request |
| `withdraw_booking_request(request)` | client | Withdraws own pending request |
| `approve_booking_request(request, note?)` / `reject_booking_request(request, note?)` | master | Decide a request in one transaction |
| `update_my_client_info(client, phone, birth_date, instagram)` | client | Edits own contact fields |
| `mark_notifications_read(ids?)` | client | "Got it" on moved-visit notices |
| `expire_my_stale_requests()` | master | Tidies expired holds (also done before every booking) |

Price and deposit: when a visit is created with a service, empty `zone`, `kind`, `price` and `deposit_amount` are copied from it. A correction linked to its primary (`corrects_appointment_id`) takes the primary service's `correction_price`. Changing the visit's service refreshes them. The master can always type another price or deposit.

## Migrations and tests

| File | What |
| --- | --- |
| `supabase/migrations/20261218000000_core_schema.sql` | Everything in "Foundation tables" above |
| `supabase/migrations/20261218010000_optional_visit_client.sql` | A visit without a client: `client_id` nullable, `guest_name` |
| `supabase/migrations/20261218020000_client_names_and_procedures.sql` | Client card: `instagram` (bare handle, unique per master), `first_name`, `last_name`; `full_name` generated ("First Last" or "@handle"). `procedure_records` and `procedure_pigments` (below) |
| `supabase/migrations/20261218030000_procedure_reminders.sql` | Reminder windows on `procedure_records` (`correction_weeks_min/max`, `refresh_months_min/max`; empty = off) and the `procedure_reminders` view: status done / booked / upcoming / due / overdue per record and kind. Replaces the planned `treatment_cycles` table. |
| `supabase/migrations/20261218040000_procedure_photos.sql` | Before / after / healed photos: `procedure_photos` (per procedure record, master only), `clients.photo_consent_at`, and the private Storage bucket `client-photos` with policies limiting each master to their own `<master_id>/` folder. Files are resized on the phone (≤1600 px, ~250 KB, plus a 480 px thumbnail) and shown via 1-hour signed URLs. Clients never see photos. |
| `supabase/tests/local/run.sh` | Schema tests on a plain local Postgres 16 (no Supabase needed): roles, RLS, booking rules, double booking under simultaneous transactions, daylight saving |

## Next migrations (planned)

### Correction and refresh: `treatment_cycles`

One row per client and zone treatment: `client_id`, `zone`, `primary_appointment_id`, `primary_done_on`, `correction_due_from` / `correction_due_to`, `correction_appointment_id`, `refresh_due_from` / `refresh_due_to`, `status` (awaiting_correction, corrected, correction_skipped, refresh_due, closed). Kept in step by a trigger on `appointments`: a completed primary opens a cycle; a completed correction closes the correction step and sets the refresh dates; a completed refresh starts the next refresh period. Today lists cycles whose window is open and not booked.

### Health questionnaire and consent

| Table | One row is | Key columns |
| --- | --- | --- |
| `questionnaire_templates` | A version of the questionnaire | `master_id` (empty = built-in), `version`, `questions` (JSON: id, type, text per language, contraindication level absolute / relative / none, zones it applies to) |
| `health_questionnaires` | A submitted questionnaire | `client_id`, `template_id`, `answers` (JSON), `flags` (computed: list of absolute and relative hits), `submitted_at`, `submitted_by` (client or master), `valid_until` (default 6 months) |
| `consent_templates` | A consent text | `master_id`, `kind` (procedure, photos_records, photos_portfolio, data_processing), `locale`, `version`, `body` |
| `consents` | A signed consent | `client_id`, `template_id`, `appointment_id` (optional), a copy of the signed `body`, `signature` (storage path of the drawn signature), `signed_at`, `signed_by_user`, `withdrawn_at` |

Submitted and signed rows are never updated (a trigger enforces it); a new version is a new row. Before a primary or refresh visit, the visit screen shows whether a valid questionnaire and consent exist and lists flags.

### Procedure record

| Table | One row is | Key columns |
| --- | --- | --- |
| `procedure_records` | **Built.** What was done, one row per zone | `client_id`, `appointment_id` (optional; unique with `zone`), `performed_on`, `zone`, `technique`, `needle`, `voltage`, `notes`. Later: `machine`, `anesthetic`, `skin_type`, `reaction` |
| `procedure_pigments` | **Built.** One pigment used | `record_id`, `position`, `brand`, `color_name`, `batch_number`, `mix_ratio`. Later: `expires_on` |
| `pigments` | The master's pigment stock list (optional) | `brand`, `color_name`, `batch_number`, `expires_on`, `is_active`. Picking from it fills `procedure_pigments`. |

Pigment batch numbers matter for traceability under the EU REACH tattoo ink rules: if a batch is recalled, the master can find every client who got it.

### Photos

`client_photos`: `client_id`, `appointment_id`, `zone`, `kind` (before, after, healed, other), `storage_path` (private bucket `client-photos/<master_id>/<client_id>/...`), `taken_at`, `shared_with_client`, `portfolio_allowed` (requires a photo consent). Storage policies mirror the table: master full control, client reads shared photos only.

### Deposits and money

`money_transactions` as in Trainly (append-only charges and payments, voided not edited, views for balances), with `source` = deposit, appointment, manual. A deposit is a payment linked to the visit. On no-show or late cancellation the deposit stays as a charge for the visit (`deposit_retained`); on a reschedule it moves to the new visit.

### Aftercare

`aftercare_templates`: `master_id` (empty = built-in), `zone`, `locale`, `title`, `body`. When a visit is done, `appointments.aftercare_template_id` is set and the client sees the text in the portal.
