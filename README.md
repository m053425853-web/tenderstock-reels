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
- `src/lib/legal.ts`: terms and privacy text, and the operator name shown there.
- `supabase/migrations`: tables, access rules, business logic and schedules.
- `supabase/functions/agents`: collects tenders (TED, mr.gov.il), translates, sends alerts. Schedules run from pg_cron.

- `src/lib/import.ts`: reads Excel and CSV stock lists. `src/lib/assistant.ts`: keyword rules behind the admin assistant. `npm test` covers both.
- `src/lib/outreach.ts`: invitation text and CSV export. Organisations come from data.gov.il on an admin's request.
- `auction_limits` table: the highest amount per category, for verified and unverified sellers. Edit it in Supabase to change the limits.

## Optional keys

Supabase, Edge Functions, Secrets:

- `DEEPL_API_KEY`: full translation. Without it, collected tenders show a translated category name above the original title.
- `TELEGRAM_BOT_TOKEN`: Telegram alerts. The connect button appears in the profile after the first run.
- `RESEND_API_KEY`, `MAIL_FROM`: email alerts.

### Connecting Resend

1. In Resend, add and verify a domain you own, then create an API key.
2. Supabase, Authentication, Emails, SMTP Settings: host `smtp.resend.com`, port `465`, user `resend`, password: the API key, sender: an address on your domain. This sends sign-up and password emails.
3. Supabase, Authentication, Emails, Templates: paste `supabase/templates/confirm.html` into "Confirm signup" and `supabase/templates/recovery.html` into "Reset password".
4. Supabase, Edge Functions, Secrets: `RESEND_API_KEY` (the same key) and `MAIL_FROM`, for example `TenderStock Reels <alerts@your-domain.com>`. This sends alert emails to people who chose email.

Vercel, Environment Variables:

- `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`: analytics, without cookies.

Stripe is not connected. `companies.plan` holds the plan (free, pro, enterprise) and nothing depends on it yet.

## First admin

Sign up, then run in the Supabase SQL editor:

```sql
update public.users set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```
