# Tiffe Beauty Studio — Architecture

Premium multi-page beauty booking platform (Hair + Makeup), Paystack deposits,
Supabase backend. This document is the Phase 1 implementation record; the
approved design direction (editorial luxury, mobile-first, identity derived
from Tiffe's portfolio) is implemented in Phase 2 (see Phase 2 section below).

## Project directory structure

```
business-site/
├── docs/architecture.md            # this document
├── index.html                      # legacy one-page prototype (preserved; main untouched)
├── package.json / tsconfig.json / next.config.ts / vitest.config.ts
├── vercel.json                     # no Vercel Cron on Hobby; see Scheduler
├── .env.example
├── src/
│   ├── app/
│   │   ├── layout.tsx  globals.css # design system (plain CSS, no Tailwind: lower build risk, light bundle)
│   │   ├── page.tsx                # / homepage (editorial hero, Hair/Makeup banners, signature services)
│   │   ├── services/page.tsx       # /services selection (two prominent banners)
│   │   ├── services/[category]/    # /services/hair, /services/makeup (SSG)
│   │   ├── book/page.tsx           # /book (?service=slug, ?category= preselection)
│   │   ├── book/confirmation/[reference]/  # verified confirmation
│   │   ├── my-booking/             # verified lookup (reference + email/phone)
│   │   ├── admin/  admin/login/    # essential admin (bookings, pricing, blocks, notifications)
│   │   └── api/
│   │       ├── services/route.ts
│   │       ├── availability/route.ts       # date+duration -> bookable slots
│   │       ├── bookings/route.ts           # create hold (RPC live / demo adapter)
│   │       ├── bookings/[reference]/route.ts  # verified lookup/status polling
│   │       ├── payments/initialize/route.ts   # Paystack initialize (DB amount)
│   │       ├── payments/demo-outcome/route.ts # DEMO ONLY simulated webhook outcome
│   │       ├── admin/route.ts              # admin state + actions (auth-checked live)
│   │       ├── webhooks/paystack/route.ts  # raw-body verify -> inbox -> 200
│   │       └── jobs/{expire-holds,process-webhooks,
│   │                 reconcile-payments,send-notifications}/route.ts
│   ├── components/
│   │   ├── SiteChrome.tsx          # header/nav/footer, demo banner, photo panels
│   │   ├── ServiceCard.tsx  Reveal.tsx   # reveal = copy-in, reduced-motion safe
│   │   └── booking/BookingFlow.tsx # 4-step journey + summary + demo checkout
│   ├── data/catalogue.ts           # single SAMPLE catalogue (mirrors seed.sql)
│   ├── features/
│   │   ├── booking/{normalize.ts,pricing.ts,holds.ts,window.ts}
│   │   ├── payments/{signature.ts,webhook-processor.ts,reconcile.ts}
│   │   ├── notifications/{templates.ts,sender.ts}  # Resend or simulated
│   │   └── demo/store.ts           # demo adapter (see below)
│   └── lib/{supabase.ts,rate-limit.ts,mode.ts}
├── supabase/
│   ├── migrations/{0001_schema,0002_rls,0003_rpcs}.sql
│   └── seed.sql                    # SAMPLE services/settings (replace before launch)
└── tests/
    ├── helpers/db.ts               # real Postgres (PGlite) + migrations
    ├── booking.test.ts             # Phase 1 critical failure scenarios
    ├── signature.test.ts           # webhook signing + normalization
    └── journey.test.ts             # Phase 2 journey (combined, failure, expiry, admin)
```

## Data model

Money is integer **kobo**; times are `timestamptz` (UTC), displayed Africa/Lagos.

- `profiles` (auth user + role owner/staff/customer), `customers`
  (normalized email/phone, `auth_user_id` nullable for guests)
- `service_categories`, `services` (price, duration, prep/cleanup buffers,
  deposit rule), `add_ons`, `service_add_ons`
- `resources` (MVP: one — Tiffe), `business_hours`, `availability_blocks`
- `bookings` — status enum `held/confirmed/expired/cancelled/completed/
  no_show/recovery_pending/payment_conflict`; `reserved_range` includes
  buffers; totals snapshotted. **Exclusion constraint**: no two bookings in
  `held`/`confirmed` for one resource may overlap in reserved time —
  enforced by Postgres under any concurrency.
- `booking_items` — per-service snapshots (combined Hair+Makeup = two items,
  one booking, one continuous block, one deposit)
- `payments` — one row per attempt, unique reference; core fields immutable
  (trigger); status transitions appended to `payment_status_history`
- `payment_allocations` — **immutable ledger** of applied money
  (deposit/balance); partial unique index guarantees a booking's deposit is
  allocated exactly once. `deposit_paid_at` is a convenience marker only.
- `refunds` + `refund_status_history` — immutable core, queued/processing/
  succeeded/failed/dead_letter, one queue entry per payment+reason
- `payment_events` — webhook inbox: `received/processing/processed/failed/
  dead_letter`, attempts, backoff, lease owner/expiry, claim token,
  unique `(provider, event_key)`
- `notifications` — outbox with unique dedupe key and claim fields
- `job_runs` (execution history + overlap lease), `hold_attempts` (hashed identifiers),
  `audit_log` (immutable), `gallery_images`, `site_settings`

Separate status axes: booking status, payment status
(`initiated/pending/succeeded/succeeded_unapplied/failed/abandoned/
refund_pending/refunded/partially_refunded`), balance derived from
allocations — never a hand-edited number.

## Booking & payment lifecycle

1. `create_booking_hold` (RPC, one transaction): advisory locks per resource
   and per identifier → expire stale holds → enforce hold limits
   **independently per normalized email and per normalized phone**
   (max 2 active holds each, max 3 creations/hour each, cooldown after 3
   expired unpaid holds/24h each; changing one identifier cannot bypass the
   other) → price from DB → insert booking + item snapshots. Overlap is
   rejected by the exclusion constraint. Hold duration configurable
   (`site_settings.hold_duration`, default 30 min, aligned with Paystack's
   Pay-with-Transfer account expiry).
2. Payment initialized server-side with the DB deposit amount; each attempt
   is its own `payments` row with a unique reference.
3. Webhook intake verifies the signature on the **raw body**, inserts into
   the inbox, returns 200. Workers claim events atomically
   (`FOR UPDATE SKIP LOCKED`) with a lease + claim token; **completion is
   conditional on the claim token and an unexpired lease**, so an expired
   lease holder cannot complete an event another worker claimed. Failed
   processing goes to `failed` with exponential backoff and is reclaimed —
   redeliveries are never discarded unless already `processed`. Business
   operations are idempotent even if an event is processed twice.
4. Processing re-verifies the transaction with Paystack's verify API, then
   `confirm_booking_payment` checks amount/currency against the booking
   snapshot in one transaction: wrong amount → unapplied + refund queued,
   never confirmed; duplicate successful payment → `succeeded_unapplied` +
   refund queued, single allocation; normal → allocate deposit, confirm,
   enqueue notifications.
5. **Late payment** (hold expired): slot still free → recover and confirm.
   Slot taken → `recovery_pending`, customer offered alternatives with a
   deadline (12h, or 2h before the appointment, whichever sooner; min 30
   min), Tiffe notified. `recover_late_payment` is transactional: rechecks
   availability and atomically reserves the alternative (exclusion
   constraint backstop) **before** applying the payment allocation.
   Decline/deadline → refund queued; refund failure → admin attention queue.
6. **Reconciliation job** (every 5 min) checks pending payments against the
   verify API — webhooks can be delayed or never arrive — prioritising
   bookings near hold expiry, using the same idempotent confirmation path.
7. Cancellation policy (no deposit credits in v1): cancel ≥48h → full
   deposit refund; one free reschedule ≥48h; <48h/no-show → deposit
   forfeited; Tiffe cancels → full refund. Rules in `site_settings`.

## Webhook signing (verified against Paystack docs, 2026-12-31)

- Current: `Paystack-Signature: t=<unix>,v1=<key id>:<hex>` — HMAC-SHA512
  over `t + "." + rawBody` keyed with the whole `whsec_...` signing secret;
  reject timestamps more than 300s from server time (replay protection;
  retries are re-signed with a fresh `t`).
  Source: https://paystack.com/docs/payments/webhooks/
- Legacy (deprecated): `x-paystack-signature` — HMAC-SHA512 of the raw body
  keyed with the secret key, no timestamp.
- Implementation (`src/features/payments/signature.ts`): raw-body,
  timing-safe comparison, prefers the current scheme, accepts legacy only
  during transition (`PAYSTACK_ALLOW_LEGACY_SIGNATURE`), and **never falls
  back to legacy when a `Paystack-Signature` header is present but invalid**.
  Set the flag to `false` once live events carry the new header.

## Scheduler & hosting: cron-job.org + Vercel Hobby + Supabase Free

Chosen initial setup (2027-01-02): Next.js on Vercel Hobby, database on
Supabase Free, external scheduling by cron-job.org. No paid infrastructure,
no Supabase `pg_cron`/`pg_net`, and no sub-daily Vercel Cron configuration:
`vercel.json` is `{}`.

cron-job.org calls these existing `GET` endpoints with
`Authorization: Bearer <CRON_SECRET>`:

| Endpoint | Schedule | Responsibility |
| --- | --- | --- |
| `/api/jobs/expire-holds` | Every minute | Expire unpaid holds and recovery deadlines |
| `/api/jobs/process-webhooks` | Every minute | Process claimed Paystack webhook inbox events |
| `/api/jobs/send-notifications` | Every minute | Send claimed notification outbox rows |
| `/api/jobs/reconcile-payments` | Every 5 minutes | Verify pending Paystack payments |

The secret is compared timing-safely after hashing. It is a dedicated,
rotatable scheduler secret stored in Vercel env vars and in each cron-job.org
job header; it must not be the Supabase service-role key or Paystack secret.

cron-job.org has a 30-second request timeout. Endpoints therefore use a
22-second internal budget, bounded batch sizes and concurrency, external-call
timeouts, and small JSON summaries. Unstarted batch items are deferred to the
next invocation. Individual record failures are counted and do not stop the
remaining batch where safe. HTTP status is `200` success/overlap-skip, `207`
partial failure, `401` unauthorized, `503` setup required, `500` total
failure.

All scheduled operations remain idempotent and recoverable: expiry/recovery
RPCs are state-guarded, webhook/notification claiming uses leases + claim
tokens + conditional completion, reconciliation reuses the idempotent
confirmation path, notifications send a stable Resend `Idempotency-Key`
(Resend retains keys for 24 hours), and missed invocations catch up because
jobs query overdue work.

Execution history is stored in `job_runs`. Migration
`0006_job_runs_scheduler.sql` adds lease/count/error fields plus
`claim_job_run` / `finish_job_run`. Claiming provides per-job overlap
protection without blocking independent jobs; stale running rows are closed
as `failed` with `lease_expired` before a recovery run is claimed.

Monitoring: enable cron-job.org failure/recovery/auto-disable notifications,
inspect its last-50 execution history, check Vercel function logs, and query
recent `job_runs`. If a job is auto-disabled after repeated failures, fix the
cause, manually verify the endpoint with the bearer header, re-enable the
job, and watch catch-up executions.

Supabase Free may pause after low activity. Successful per-minute job queries
may help prevent pausing, but this is not guaranteed and must not be relied on
as a production availability promise. A paused project must be resumed from
the Supabase dashboard.

## Security

Supabase Auth for admin; RLS on every table. Public reads only active
services/categories/gallery/settings/hours. Bookings/payments/customers have
no public access; authenticated customers see only their own rows; admin via
`profiles.role`. Guest lookup (Phase 3) via verified server endpoint
(reference + email/phone, rate-limited). Service-role key server-only.

### Booking window

Customers can book up to **60 days ahead** by default
(`NEXT_PUBLIC_BOOKING_WINDOW_DAYS`, read on client and server so they
always agree). The date picker pages a week at a time with month labels
and prev/next-week navigation; closed Sundays render disabled. The
window is enforced server-side in the availability API, demo adapter and
hold creation (`outside_booking_window`), not just hidden in the UI.
(Previously the picker hardcoded 14 days, hiding later availability.)

## Phases

- **Phase 1 (this branch)**: schema/RLS/RPCs, holds, Paystack
  webhook/reconciliation machinery, job endpoints, integration tests for
  critical failure scenarios. Minimal placeholder page only.
- **Phase 2**: public multi-page experience (homepage, Hair/Makeup banners
  and pages, listings/pricing/galleries), complete booking flow with
  preselection + combined Hair+Makeup, essential notifications (customer
  confirmation, payment confirmation, owner new-booking), admin booking
  management incl. cancellation/rescheduling, payment-failure/expiry
  handling.
- **Phase 3**: About/Gallery/Contact, verified customer lookup +
  self-service reschedule/cancel, WhatsApp/SMS reminders, polish,
  performance/SEO. No deposit credits until a proper ledger is built.

## Tests

`npm test` runs Vitest against **real Postgres** (PGlite WASM) with the
actual migrations: overlapping holds rejected, expired hold frees slot,
independent email/phone hold limits, single deposit allocation, duplicate
payment unapplied + refund queued, wrong amount not confirmed, allocation
immutability, late-payment recovery (free/taken/deadline), webhook
claim/fail/requeue/lease-expiry conditional completion, signature schemes
(valid/tampered/replay/legacy transition), phone/email normalization.

Not yet verified live: Supabase project, Paystack account/keys/webhook
delivery, Vercel deployment/cron plan. Those need Tiffe's accounts.


## Phase 2 — customer-facing website & booking experience

Routes: `/`, `/services`, `/services/hair`, `/services/makeup`,
`/book` (preselection via `?service=<slug>` / `?category=<hair|makeup>`),
`/book/confirmation/[reference]`, `/my-booking`, `/admin`, `/admin/login`.
Public nav: Services · Hair · Makeup · My Booking · Book Now (no owner
sign-in; no admin link anywhere on the public site, footer included).

Accounts: customers book as **guests** — no sign-up/login ("No account needed
to book" is shown before the journey begins; full name, email and phone are
collected). Identity for lookup is booking reference + registered email/phone
(verified, rate-limited, generic errors). A verified lookup issues a
short-lived (15-minute) HMAC-signed manage token scoped to that booking;
sensitive actions (customer cancellation) require it.

Admin: **no public-facing admin links anywhere, including the footer.**
Tiffe/staff reach the dashboard directly at `/admin` / `/admin/login`
(bookmark it). Unauthenticated `/admin` redirects to `/admin/login`.
Live mode is Supabase Auth email/password with owner/staff role verified
server-side on every admin page/API/action, RLS maintained, and **no public
admin registration** — owner/staff accounts are provisioned or invited via
Supabase only. Demo mode auto-enables in development (unless `DEMO_MODE=false`) on a
non-production build and is entered only through `/admin/login` (demo cookie
gate); production builds never serve demo/sample data — without Supabase
configuration, APIs return `503 setup_required` and `/admin/login` shows a
setup-required notice. Hiding the URL is not the security mechanism.

Name note (2027-01-01): the owner is **Tiffe** (with an e), corrected from
"Tiff"; working name "Tiffe Beauty Studio". Earlier domain/handle checks were
run against the "Tiff" spelling and must be rechecked for "Tiffe" before
buying a domain or locking handles. Footer social/contact entries are labelled "TBC" chips,
not dead links, until Tiffe confirms her Instagram/WhatsApp/email.

Design: "Noir & Pearl" editorial identity (chosen by the user 2027-01-01) —
near-black espresso (#171210), warm white/pearl background, soft taupe
neutrals, muted bronze accent used sparingly; serif display type, asymmetric
banners that stack on mobile. Interim pending Tiffe's portfolio photography,
against which the palette will be checked.
No portfolio photos exist yet, so visual panels are typographic/gradient
placeholders explicitly captioned as such — no stock presented as Tiffe's
work. Sample services/prices are labelled sample throughout. Plain global
CSS (no Tailwind) chosen for build reliability and bundle weight; one
copy-in reveal animation, disabled under `prefers-reduced-motion`.

Booking journey: services (multi-select across Hair+Makeup, add-ons) →
date/time (live availability, combined duration) → details (validated,
normalized) → hold (30-min countdown) → Paystack deposit → payment-pending
polling → verified confirmation. Failed payment keeps the hold and offers
retry with a new attempt; expired hold releases the slot with a restart
path. Loading, empty, error, success and pending states throughout.

### Demo adapter vs live path

Until Supabase/Paystack are configured, the same API routes run against
`src/features/demo/store.ts`: an in-memory persistence/payment simulator
implementing the Phase 1 rules (independent email/phone hold limits, expiry,
buffer-inclusive overlap, combined pricing via shared `priceBooking`, single
deposit allocation, duplicate-payment refund queue, notification outbox)
with a clearly-labelled demo checkout (success/failure/pending). It is not
a second production implementation: setting `NEXT_PUBLIC_SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` switches routes to the Postgres RPCs, and
`PAYSTACK_SECRET_KEY` enables real Paystack checkout + webhook confirmation.
Demo mode shows a banner on every page; demo admin contains sample data only.
Live admin requires a Supabase Auth bearer token whose profile role is
owner/staff, checked server-side on every admin API request.

### Notifications

Outbox-based (`notifications` table live; in-memory outbox in demo) with
templates for customer booking confirmation, payment confirmation, payment
failure, hold expiry, cancellation, rescheduling, and new-booking alert to
Tiffe. Sender: Resend when `RESEND_API_KEY` is set, otherwise simulated and
logged — never silently dropped. `send-notifications` job claims, sends and
conditionally completes; failures back off for retry.

### Still needed from Tiffe before launch

Business name confirmation, real service list/prices/durations/add-ons,
deposit rule, cancellation policy, working hours, studio location,
portfolio photos, Instagram/WhatsApp contact, Paystack account
(Starter vs CAC-registered), Supabase project, Resend/domain setup.
