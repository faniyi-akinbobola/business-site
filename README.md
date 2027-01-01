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

## Scheduler / hosting note

`vercel.json` defines 1-minute and 5-minute cron jobs. **Vercel Hobby only
allows daily cron; these frequencies require Vercel Pro** (verified
2026-12-31, see docs/architecture.md). On Hobby, remove `crons` from
`vercel.json` and drive `/api/jobs/*` from Supabase `pg_cron` or Upstash
QStash with the `CRON_SECRET` bearer token instead.

## Required environment

See `.env.example`: Supabase URL/anon/service-role keys, Paystack secret +
public keys, `PAYSTACK_WEBHOOK_SECRET` (whsec_…), legacy-signature
transition flag, `CRON_SECRET`, hold duration.
