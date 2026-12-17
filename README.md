# Beauty CRM

Phone-first web app for permanent makeup masters (brows, lips, eyeliner): clients, services, calendar and booking. Next: procedure records, health questionnaire and consent, before and after photos, deposits, correction and refresh reminders, aftercare.

The master pays and gets a workspace. Clients join by the master's invite link and use a free portal.

Languages: Ukrainian (default), Czech, English. See [docs/languages.md](docs/languages.md).

Stack: Next.js 16 and TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Row Level Security) in Frankfurt, Vercel.

- Product spec: [docs/product-spec.md](docs/product-spec.md)
- Data model: [docs/data-model.md](docs/data-model.md)
- Migrations: `supabase/migrations/`
- Schema tests (plain Postgres 16, no Supabase needed): `supabase/tests/local/run.sh`

## Screens

| Who | Screens |
|---|---|
| Master (`/m`) | Today, Calendar (week list, or a grid with day, 3 days, work week, week and month views: tap to add a visit, drag to move or resize), New visit, Visit (done, no-show, cancel by master or client with the late flag, change time, price, deposit, notes, private note), Clients (Instagram first, then first and last name; search, add, edit, invite link, private notes, visits, procedure records with zone, technique, pigments and colours, needle and voltage), Requests (approve or decline bookings and moves), Settings (profile, services, working hours, time off, booking rules, language) |
| Client (`/c`) | Visits (upcoming, requests, past, "your master moved a visit" notices), Book (service → day → time), Ask to move, Profile (contact fields, master's contact, language) |

Anyone who signs up without an invite becomes a master and gets a workspace. Clients join only through an invite link.

## Setup

### 1. Supabase

1. Project in **Central EU (Frankfurt)**.
2. **SQL Editor**: paste and run each file in `supabase/migrations/`, oldest first. (Or let the Supabase GitHub integration apply them on merge.)
3. **Authentication → URL Configuration**:
   - Site URL: the Vercel production address, e.g. `https://beauty-crm.vercel.app`
   - Redirect URLs: `https://*.vercel.app/**` and `http://localhost:3000/**`
4. **Authentication → Sign In / Providers → Email**: while testing you can turn off "Confirm email"; turn it back on before real use.

### 2. Environment variables

Two values from Supabase: **Project Settings → API Keys** (publishable key) and **Data API** (project URL).

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, e.g. `https://abcd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_...`). The legacy anon key also works. |

Both are public by design; data is protected by Row Level Security. Never put the secret (service role) key in this app.

### 3. Vercel

1. **Add New → Project**, import `kurdyukov/beauty_crm`. Framework: Next.js (detected). `vercel.json` pins the functions to Frankfurt (`fra1`).
2. Add the two environment variables above for **Production** and **Preview**.
3. Deploy. Every pull request gets its own preview link.

### 4. Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # http://localhost:3000
npm run lint
npm run build
```

Regenerate database types after a schema change:
`npx supabase gen types typescript --project-id <id> --schema public > src/lib/supabase/database.types.ts`
