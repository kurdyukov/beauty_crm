# Languages

Beauty CRM speaks **Ukrainian** (українська, the default), **Czech** (čeština) and **English**.

## How the language is chosen

1. If the person picked a language with the switcher, that one.
2. Otherwise the phone's own language (Safari sends it with every page). Czech and English phones get Czech and English. A Russian phone gets Ukrainian; anything else gets Ukrainian too.

The switcher is on the sign-in page, the invite page, the master's **Settings** and the client's **Profile**. The choice is kept on the phone (a cookie) and in the person's profile (`profiles.locale`), so it follows them to another phone. A new account saves the language it was created in, and a new workspace starts with it as `masters.default_locale`.

Dates and times follow the language too, always in 24-hour time and in the master's time zone.

## Where the text lives

| File | Language |
| --- | --- |
| `src/lib/i18n/en.ts` | English, the reference shape |
| `src/lib/i18n/uk.ts` | Ukrainian |
| `src/lib/i18n/cs.ts` | Czech (feminine forms: klientka, mistrová) |

All three have the same shape; the build fails if a text is missing in one of them. Messages raised by database functions are in English in SQL and translated in the `db` section of each file.

## Supabase's own emails

The sign-up confirmation email is sent by Supabase, so it stays in English until its template is changed in **Authentication → Emails → Templates**. The app stores the language of new accounts in the user's metadata as `locale`, which a template can use, for example `{{ if eq .Data.locale "uk" }}...{{ end }}`.
