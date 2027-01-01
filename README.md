# TenderStock Reels

Vertical feed of stock lots, public tenders and group tenders, in Hebrew, English and Arabic.
Next.js on Vercel, Supabase for data, sign-in, storage, realtime and background agents.

```
npm install
cp .env.example .env.local
npm run dev
```

## Where things are

- `src/app/[lang]`: pages. `src/components`: screens. `src/lib/i18n.ts`: all interface text.
- `src/lib/studio.ts`: turns photos into a 9:16 video in the browser and checks the result.
- `supabase/migrations`: tables, access rules, business logic and schedules.
- `supabase/functions/agents`: collects tenders (TED, mr.gov.il), translates, sends alerts. Schedules run from pg_cron.

## Optional keys

Supabase, Edge Functions, Secrets:

- `DEEPL_API_KEY`: full translation. Without it, collected tenders show a translated category name above the original title.
- `TELEGRAM_BOT_TOKEN`: Telegram alerts. The connect button appears in the profile after the first run.
- `RESEND_API_KEY`, `MAIL_FROM`: email alerts.

Vercel, Environment Variables:

- `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`: analytics, without cookies.

Stripe is not connected. `companies.plan` holds the plan (free, pro, enterprise) and nothing depends on it yet.

## First admin

Sign up, then run in the Supabase SQL editor:

```sql
update public.users set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```
