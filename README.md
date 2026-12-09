# CleanLaunch

Startup launches + discovery feed + lifetime deals.

## Stack (kept deliberately small)
- **Next.js 16** (App Router, Server Components, Server Actions) + TypeScript (strict)
- **Supabase** — Postgres, Auth, Storage. Security enforced by **Row Level Security**.
- **Zod** — validation of every input on the server.
- **No UI/CSS library.** Plain CSS Modules + design tokens in `src/app/globals.css`. System font stack (0 KB fonts).

## Setup
1. Create a Supabase project.
2. `cp .env.example .env.local` and fill the values (Project Settings → API).
3. Run `supabase/migrations/0001_init.sql` in the Supabase SQL editor.
4. Supabase → Authentication → URL Configuration:
   - Site URL: `http://localhost:3000` (prod: your domain)
   - Redirect URLs: `http://localhost:3000/auth/callback`, `https://yourdomain.com/auth/callback`
5. (Optional) Enable Google / GitHub under Authentication → Providers.
6. `npm run dev`

## Database migrations
Run in order in the Supabase SQL editor, **each file as its own run**:
`0001_init.sql` → `0002_storage_and_features.sql` → `0003_search_profiles_deals.sql` → `0004_review_status.sql` → `0005_admin.sql` → `0006_onboarding_reviews_media.sql` → `0007_listing_details_orders.sql` → `0008_payments_razorpay.sql` → `0009_premium_ads.sql` → `0010_analytics.sql` → `0011_cleanup.sql` → `0012_maker_profiles.sql` → `0013_email.sql` → `0014_limits.sql`.
(0004 must run separately before 0005: Postgres can't use a new enum value in the same transaction that adds it.)

### Review loop
`pending` → admin approves (with launch date / feature flag), requests changes (note), or rejects (final).
`changes_requested` → maker edits → automatically back to `pending`. Every decision is written to the
audit log (`admin_actions`) and sends the maker an in-app notification.

Make yourself admin (SQL editor):
```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## Auth emails (Resend SMTP + branded templates)
1. Resend → Domains: verify the sending domain (SPF + DKIM + DMARC records).
2. Supabase → Authentication → Emails → **SMTP Settings** → enable custom SMTP:
   host `smtp.resend.com`, port `465`, user `resend`, password = Resend API key,
   sender `CleanLaunch <noreply@your-domain>`.
3. Supabase → Authentication → Emails → **Templates**, paste from `supabase/templates/`:
   | Template | Subject | File |
   |---|---|---|
   | Confirm signup | Confirm your CleanLaunch email | `confirm-signup.html` |
   | Reset password | Reset your CleanLaunch password | `reset-password.html` |
   | Change email address | Confirm your new email | `change-email.html` |
4. Authentication → Rate Limits: raise "emails per hour" (only possible with custom SMTP).

Email links go to `/auth/confirm?token_hash=…`, which works even if the link is opened on another device.

## Structure
```
src/
  proxy.ts                 # refreshes session, guards protected routes (Next 16 "middleware")
  app/(auth)/              # login, signup, forgot/reset password + server actions
  app/auth/callback/       # PKCE code exchange (email confirm, reset, OAuth)
  app/dashboard/           # protected
  components/              # UI components + their .module.css
  lib/env.ts               # validated env vars (fails fast)
  lib/auth.ts              # getUser / requireUser (server-only)
  lib/supabase/            # server, browser, proxy clients
  lib/validation/          # zod schemas
supabase/migrations/       # SQL schema + RLS policies (source of truth)
```

## Security checklist (already in place)
- RLS on every table; users cannot change their role, self-approve products, fake upvote counts or activate deals (DB triggers).
- `getUser()` verifies the JWT with Supabase on the server — never trust cookies alone.
- Open-redirect protection (`lib/safe-redirect.ts`); no user enumeration in auth messages.
- Strict security headers + CSP (`next.config.ts`); `poweredByHeader` off.
- `server-only` guards keep server code out of the client bundle.
- Secret key is never prefixed `NEXT_PUBLIC_`; `.env*` is git-ignored.

## Before production
- Enable **leaked password protection**, **CAPTCHA** (Turnstile) and rate limits in Supabase Auth.
- Custom SMTP (Resend) for auth emails.
- Generate DB types: `npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts`.

## Business model & payments (Razorpay)

CleanLaunch is a weekly launch board (no marketplace). Revenue: a one-time **Premium** listing per product and **weekly ad slots** (homepage feed + sidebar), one advertiser per slot per ISO week. Prices live in `src/lib/pricing.ts`.

1. Fill `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL` in `.env.local` (see `.env.example`). Never commit them.
2. Razorpay → Payment capture: **automatic**. Webhook: `https://<domain>/api/webhooks/razorpay` with `payment.captured`, `order.paid`, `refund.processed`.
3. Flow: `/pricing` → `create_payment` (reserves ad weeks for 30 min) → Razorpay modal → signature verified on the server → `activate_payment` (idempotent, also called by the webhook) → badge/ad live + receipt email.
