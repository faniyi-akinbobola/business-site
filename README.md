# Tiff Beauty Studio — Booking Platform

Premium booking platform for a beauty business offering **Makeup** and
**Hair Styling**, owned by Tiff. Currency: Nigerian naira (₦). Deposits via
Paystack. Architecture: see [docs/architecture.md](docs/architecture.md).

> Branch `feat/nextjs-redesign`: **Phase 1 — foundation & booking
> infrastructure**. The original one-page prototype (`index.html`) is
> preserved in Git history on `main` and still present on this branch; the
> public multi-page experience is Phase 2. Sample services/prices in
> `supabase/seed.sql` are placeholders — replace with Tiff's real menu,
> location, hours and portfolio before launch.

## What's in Phase 1

- Next.js (App Router) + TypeScript scaffold; minimal placeholder page.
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

Without `PAYSTACK_SECRET_KEY`, payment initialization runs in simulated
mode (no real checkout). Without Supabase env vars, API routes that need the
database will error — the tests do not need a live Supabase project.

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
