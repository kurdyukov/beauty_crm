# Beauty CRM: product spec (v0.1)

Working name: **Beauty CRM**. Status: draft for review.

## 1. What it is

A phone-first web app for independent **permanent makeup (PMU) masters**: brows, lips, eyeliner. The master runs the whole client cycle in one place: booking, health questionnaire and consent, the procedure record (pigments, batch, needle), before and after photos, the free correction visit, and the refresh reminder a year later.

| Item | Value |
| --- | --- |
| Model | B2B2C. The master pays for a workspace; clients use a free portal. |
| First market | Ukrainian-speaking masters working in the Czech Republic |
| Languages | Ukrainian (default), Czech, English. No Russian. |
| Device | iPhone first, used in Safari and added to the Home Screen |
| Time | The master's time zone, Europe/Prague by default, 24-hour time |
| Money | CZK by default. Recorded, not processed online. |
| Stack | Next.js, TypeScript, Tailwind, Supabase (Postgres, Auth, RLS, Storage) in Frankfurt, Vercel |

## 2. Roles

| Role | How they get in | What they do |
| --- | --- | --- |
| Master | Signs up without an invite; gets a workspace | Everything in their own workspace |
| Client | Opens the master's invite link and signs up | Books, fills in the questionnaire, signs consent, sees own visits, aftercare and shared photos |

A client card exists before the client has a login: the master can run a client entirely by hand. The invite only links a login to the card. One person can be a client of several masters, with a separate card in each workspace.

## 3. How a PMU client cycle works

```
Consultation (optional, free, 30 min)
   ↓
Primary procedure (2 to 3 h, deposit taken when booking)
   ↓  questionnaire + consent signed before the start
   ↓  procedure record: pigments, batch, needle, technique, anesthetic
   ↓  before / after photos, aftercare sent
Correction (4 to 8 weeks later, usually included or discounted)
   ↓  healed photo
Refresh (12 to 18 months later, paid)
```

The app knows this cycle and drives it:

- When a **primary procedure** is marked done, the app opens a **correction window** for that client and zone, from week 4 to week 8 (per service). The master books it in one tap from the visit, or the client books it from the portal. The Today screen lists corrections that are due and not booked.
- When the correction (or the primary, if no correction happened) is done, the app sets a **refresh due** date (12 to 18 months, per service) and lists clients who are due for a refresh.

## 4. Scope

### Foundation (first pull requests)

| Area | Master | Client |
| --- | --- | --- |
| Account | Sign up, workspace setup (name, studio address, phone, Instagram) | Join by invite, profile, language |
| Languages | uk / cs / en switcher, follows the phone otherwise | Same |
| Clients | List, search, add, edit, invite link, private notes | Own card, editable contact fields |
| Services | Catalog: name, zone (brows, lips, eyes, other), kind (consultation, primary, correction, refresh, removal, other), duration, price, deposit, correction and refresh windows, online booking on or off | Sees services open for online booking |
| Calendar | Day and week list; working hours, time off, booking rules | – |
| Booking | Book for a client; approve or reject requests; move directly | Book free times; ask to move; a pending request holds its slot 24 h |
| Today | Today's visits and pending requests | Upcoming and past visits |

### Next (planned, the schema leaves room for them)

| Area | What |
| --- | --- |
| Correction and refresh | Correction window after a primary, refresh due date, lists on Today, client reminder in the portal |
| Health questionnaire | Filled by the client in the portal before the first procedure (or by the master with the client). Answers kept per version. Contraindications are flagged: **absolute** (pregnancy, breastfeeding, chemotherapy, uncontrolled diabetes, epilepsy, keloid scars, active skin disease in the area) and **relative** (blood thinners, isotretinoin in the last 6 to 12 months, herpes for lips, Botox or fillers in the area recently, allergies to anesthetic or pigments). A flag warns the master; it does not block. |
| Consent | Consent text per master and language, signed in the portal with a drawn signature; the signed text, time and version are stored and cannot change. Separate consent for photos (records only, or portfolio use). |
| Procedure record | Per visit: zone, technique (e.g. powder brows, hair strokes, lip blush, lash line), pigments (brand, color, batch, expiry), needle (type, configuration), machine, anesthetic (product, when), skin reaction, notes. A correction sees the primary's record. |
| Photos | Private before, after and healed photos in Supabase Storage. Master only by default; the master can share a photo with the client. |
| Deposits and no-shows | Deposit amount per service. The master records it when received. Rules: late cancellation under N hours or no-show keeps the deposit; otherwise the deposit moves to the rebooked visit or is refunded. |
| Payments | Money ledger like Trainly: charges, payments (cash, transfer, card), balance per client. |
| Aftercare | Instructions per zone in uk / cs / en. Sent to the client's portal when the visit is done. |
| Notifications | Email or push reminders (visit tomorrow, correction due, refresh due) |

### Left out

Memberships, recurring sessions, training plans, group visits, online payment processing.

## 5. Business rules (defaults, the master can change most)

| Topic | Rule |
| --- | --- |
| Booking mode | Manual approval by default; automatic optional per master |
| Pending request | Holds its slot for 24 hours, never past the slot's start |
| Moves | Client moves need approval; master moves are direct and the client sees a notice |
| History | Visits are cancelled, never deleted. Consents, questionnaires and procedure records are never edited after signing or closing; corrections are new rows. |
| Correction window | From the service: default 4 to 8 weeks after the primary |
| Refresh | From the service: default 12 to 18 months after the last procedure in that zone |
| Deposit | From the service. Kept on no-show or late cancellation (default under 48 hours). |
| Double booking | Blocked by the database, also under simultaneous taps |

## 6. Privacy (GDPR)

Health answers and face photos are **special category data** under GDPR. The app therefore:

- stores them in the EU (Supabase Frankfurt), readable only by the master and the client themself (Row Level Security; photos in a private bucket with signed links),
- asks for explicit consent before the questionnaire and before photos,
- keeps a record of who signed what and when,
- lets the master export or delete a client's data on request.

The master is the data controller; the app is the processor. Terms and a processing agreement are needed before selling.

## 7. Open product decisions

See the questions in the pull request. Defaults above are used until decided.
