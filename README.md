# Tiffe Beauty Studio — Booking Platform

Premium booking platform for a beauty business offering **Makeup** and
**Hair Styling**, owned by Tiffe. Currency: Nigerian naira (₦). Deposits via
Paystack. Architecture: see [docs/architecture.md](docs/architecture.md).

> Branch `feat/nextjs-redesign`: **Phase 2 — customer-facing website &
> booking experience** (on the Phase 1 foundation). The original one-page prototype (`index.html`) is
> preserved in Git history on `main` (removed from this branch); the
> public multi-page experience is now built (Phase 2). Design: "Noir & Pearl"
> (near-black espresso, pearl, taupe, muted bronze), interim pending Tiffe's portfolio. Sample services/prices in
> `supabase/seed.sql` are placeholders — replace with Tiffe's real menu,
> location, hours and portfolio before launch.

## What's in Phase 2 (plus Phase 1 foundation)

- Premium editorial homepage, `/services` Hair/Makeup banners, dedicated
  `/services/hair` + `/services/makeup` pages (sample menu labelled as such;
  typographic photo placeholders until Tiffe's portfolio arrives — no stock
  presented as her work).
- Complete booking journey at `/book`: combined Hair+Makeup, add-ons, live
  availability, 30-min hold with countdown, Paystack deposit, payment-pending
  polling, failed-payment retry, expired-hold recovery, verified confirmation
  and `/my-booking` lookup (reference + email/phone).
- Essential notifications (customer confirmation/payment/failure/expiry,
  Tiffe new-booking alert) via outbox + Resend or simulated sender.
- Essential admin at `/admin`: bookings, cancel/reschedule, service pricing,
  availability blocks, notification log. Live mode requires Supabase Auth +
  owner/staff role checked server-side.
- **Demo mode** (local development only): auto-enabled in development (set `DEMO_MODE=false` to disable)
  (see `.env.example`). Same API routes backed by an in-memory adapter
  implementing the Phase 1 rules, with a labelled simulated checkout. Demo
  mode never runs in production builds; production without Supabase
  configuration returns `503 setup_required` instead of serving sample data.
- **Admin access**: no admin links anywhere on the public site (footer
  included). Tiffe/staff go directly to `/admin/login` (bookmark it).
  Unauthenticated `/admin` redirects there. Live sign-in is Supabase Auth +
  owner/staff role verified server-side; there is no public admin
  registration — accounts are provisioned/invited via Supabase only.
- **Guest booking**: no account needed (stated before the journey starts).
  Lookup/management uses booking reference + verified email/phone, issuing a
  short-lived manage token for sensitive actions such as cancellation.
- **Name**: owner is **Tiffe** (with an e; corrected 2027-01-01). Earlier
  domain/handle availability checks used the "Tiff" spelling — recheck
  domains, Instagram handle and CAC name for "Tiffe" before locking in.
- Supabase Postgres schema with database-level overlap prevention
  (exclusion constraint on buffer-inclusive reserved ranges), RLS on every
  table, immutable payment allocation ledger.
- Transactional RPCs: booking holds with independent email/phone abuse
  limits, idempotent payment confirmation, duplicate-payment refund queue,
  late-payment recovery with alternative slots, webhook inbox claiming with
  leases + conditional completion, notification outbox.
- Paystack webhook intake with raw-body signature verification (current
  `Paystack-Signature` whsec scheme + legacy transition), scheduled
  reconciliation against the verify API.
- Integration tests against real Postgres (PGlite) covering the critical
  failure scenarios.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Supabase + Paystack test keys
npm run dev
npm test                     # integration + signature tests
npm run typecheck
```

Without Supabase env vars the site runs in **demo mode** (banner shown):
sample catalogue, in-memory bookings, simulated Paystack checkout — fully
clickable for review, no real booking/payment. With Supabase + Paystack keys
set, the same routes use Postgres RPCs and real Paystack checkout.

## Database

Apply migrations in order, then seed (sample data):

```bash
supabase db push             # or run supabase/migrations/*.sql in the SQL editor
psql "$DATABASE_URL" -f supabase/seed.sql
```

## Scheduler / hosting: Vercel Hobby + Supabase Free + cron-job.org

The initial zero-cost setup keeps the Next.js app on **Vercel Hobby**, the
database on **Supabase Free**, and uses **cron-job.org** as the external
scheduler. `vercel.json` intentionally contains no Vercel Cron entries because
Hobby does not allow the required sub-daily schedules. Supabase `pg_cron` /
`pg_net` are not used.

Create four cron-job.org jobs after the production URL and `CRON_SECRET` are
configured in Vercel. Replace `https://your-domain.example` with the real
production origin. Every job uses method `GET` and this custom header:

```http
Authorization: Bearer <CRON_SECRET>
```

Do not put the secret in the URL. Use a dedicated, rotatable `CRON_SECRET`;
never reuse the Supabase service-role key or Paystack secret.

| Title | URL | Schedule |
| --- | --- | --- |
| Tiffe expire holds | `https://your-domain.example/api/jobs/expire-holds` | Every minute |
| Tiffe process webhooks | `https://your-domain.example/api/jobs/process-webhooks` | Every minute |
| Tiffe send notifications | `https://your-domain.example/api/jobs/send-notifications` | Every minute |
| Tiffe reconcile payments | `https://your-domain.example/api/jobs/reconcile-payments` | Every 5 minutes |

For each job, enable failure, recovery and automatic-disable notifications.
cron-job.org times out after 30 seconds; the endpoints use a 22-second
internal budget, bounded batches/concurrency and small JSON responses.
Responses are `200` for success or overlap-skip, `207` for partial failure,
`401` for bad/missing secret, `503` when Supabase setup is missing, and `500`
for total job failure.

Each live invocation performs real Supabase work and writes execution history
to `job_runs` (execution id, start/end, status, processed/failure counts,
detail and error). Per-job overlap protection uses `claim_job_run`; stale
running rows are recovered as failed after their lease expires. Independent
jobs do not block each other.

Monitoring and recovery:

1. Check cron-job.org execution history for status, timeout and response body.
2. Check Vercel function logs for the same endpoint/time.
3. Query recent `job_runs` in Supabase for status, counts and errors.
4. If Supabase is paused, resume it from the Supabase dashboard; customer
   traffic does not automatically wake a paused free project.
5. Fix the root cause, manually call the endpoint once with the bearer header,
   confirm `200`/`207` as appropriate, then re-enable the cron-job.org job if
   it was auto-disabled after repeated failures.
6. Watch the next few executions and confirm overdue holds, webhooks,
   notifications and payments catch up.

Regular successful job queries may help prevent Supabase Free inactivity
pausing, but this is **not guaranteed**. Supabase does not publish an exact
activity threshold, and pausing remains a free-tier production risk.

## Required environment

See `.env.example`. Production Vercel variables: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`,
`PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_ALLOW_LEGACY_SIGNATURE`, `CRON_SECRET`,
`LOOKUP_TOKEN_SECRET`, `BOOKING_HOLD_MINUTES`,
`NEXT_PUBLIC_BOOKING_WINDOW_DAYS`, `RESEND_API_KEY`,
`NOTIFICATIONS_FROM_EMAIL`, `OWNER_NOTIFICATION_EMAIL`. Do not set
`DEMO_MODE=true` in production. Apply Supabase migrations in order, including
`0006_job_runs_scheduler.sql`, before enabling cron-job.org jobs.
