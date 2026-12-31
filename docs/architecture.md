# Tiff Beauty Studio — Architecture

Premium multi-page beauty booking platform (Hair + Makeup), Paystack deposits,
Supabase backend. This document is the Phase 1 implementation record; the
approved design direction (editorial luxury, mobile-first, identity derived
from Tiff's portfolio) is implemented in Phase 2.

## Project directory structure

```
business-site/
├── docs/architecture.md            # this document
├── index.html                      # legacy one-page prototype (preserved; main untouched)
├── package.json / tsconfig.json / next.config.ts / vitest.config.ts
├── vercel.json                     # cron schedules (requires Vercel Pro, see Scheduler)
├── .env.example
├── public/images/{brand,services,gallery}/        # Phase 2 assets
├── src/
│   ├── app/
│   │   ├── layout.tsx  page.tsx                   # Phase 1 placeholder only
│   │   ├── (marketing)/                          # Phase 2: homepage, services,
│   │   │                                         #   services/hair, services/makeup,
│   │   │                                         #   gallery, about, contact
│   │   ├── (booking)/book/                       # Phase 2 booking flow
│   │   ├── my-booking/                           # Phase 3 verified lookup
│   │   ├── admin/                                # Phase 1/2 dashboard
│   │   └── api/
│   │       ├── availability/route.ts
│   │       ├── bookings/route.ts                 # create hold (RPC-backed)
│   │       ├── payments/initialize/route.ts      # Paystack initialize (DB amount)
│   │       ├── webhooks/paystack/route.ts        # raw-body verify -> inbox -> 200
│   │       └── jobs/{expire-holds,process-webhooks,
│   │                 reconcile-payments,send-notifications}/route.ts
│   ├── components/{ui,aceternity,react-bits,layout,marketing,services,booking,admin}/
│   │                                         # Phase 2; copied-in, customized, pruned
│   ├── features/
│   │   ├── booking/{normalize.ts,pricing.ts,holds.ts}
│   │   ├── payments/{signature.ts,webhook-processor.ts,reconcile.ts}
│   │   ├── services/  notifications/  admin/     # Phase 2
│   ├── lib/{supabase.ts,rate-limit.ts}
│   └── config/  hooks/  types/  styles/  data/   # Phase 2
├── supabase/
│   ├── migrations/
│   │   ├── 0001_schema.sql         # tables, enums, exclusion constraint, immutability
│   │   ├── 0002_rls.sql            # row level security policies
│   │   └── 0003_rpcs.sql           # transactional domain operations
│   └── seed.sql                    # SAMPLE services/settings (replace before launch)
└── tests/
    ├── helpers/db.ts               # real Postgres (PGlite) + migrations
    ├── booking.test.ts             # critical failure scenarios
    └── signature.test.ts           # webhook signing + normalization
```

## Data model

Money is integer **kobo**; times are `timestamptz` (UTC), displayed Africa/Lagos.

- `profiles` (auth user + role owner/staff/customer), `customers`
  (normalized email/phone, `auth_user_id` nullable for guests)
- `service_categories`, `services` (price, duration, prep/cleanup buffers,
  deposit rule), `add_ons`, `service_add_ons`
- `resources` (MVP: one — Tiff), `business_hours`, `availability_blocks`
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
- `job_runs` (unique job+window), `hold_attempts` (hashed identifiers),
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
   min), Tiff notified. `recover_late_payment` is transactional: rechecks
   availability and atomically reserves the alternative (exclusion
   constraint backstop) **before** applying the payment allocation.
   Decline/deadline → refund queued; refund failure → admin attention queue.
6. **Reconciliation job** (every 5 min) checks pending payments against the
   verify API — webhooks can be delayed or never arrive — prioritising
   bookings near hold expiry, using the same idempotent confirmation path.
7. Cancellation policy (no deposit credits in v1): cancel ≥48h → full
   deposit refund; one free reschedule ≥48h; <48h/no-show → deposit
   forfeited; Tiff cancels → full refund. Rules in `site_settings`.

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

## Scheduler & hosting (verified 2026-12-31)

Vercel Cron limits: **Hobby = minimum interval once per day** (within the
scheduled hour); **Pro/Enterprise = once per minute**. All plans allow up to
100 cron jobs per project. A sub-daily schedule on Hobby fails deployment.
Source: https://vercel.com/blog/cron-jobs (December 2026 update).

Therefore the 1-minute/5-minute jobs in `vercel.json` **require Vercel Pro**
(or Enterprise). If the project stays on Hobby, remove `crons` from
`vercel.json` and drive the same endpoints externally — Supabase `pg_cron`
(+ `pg_net`) for database jobs, or Upstash QStash schedules calling
`/api/jobs/*` with the `CRON_SECRET` bearer token. The endpoints are
scheduler-agnostic.

All scheduled operations are idempotent and recoverable: expiry/recovery
RPCs are state-guarded, webhook/notification claiming uses leases +
conditional completion, reconciliation reuses the idempotent confirmation
path, and `job_runs` records job+window uniqueness.

Jobs: `expire-holds` 1m, `process-webhooks` 1m, `send-notifications` 1m
(sender wired in Phase 2; Phase 1 fails claimed rows back with backoff
rather than dropping them), `reconcile-payments` 5m.

## Security

Supabase Auth for admin; RLS on every table. Public reads only active
services/categories/gallery/settings/hours. Bookings/payments/customers have
no public access; authenticated customers see only their own rows; admin via
`profiles.role`. Guest lookup (Phase 3) via verified server endpoint
(reference + email/phone, rate-limited). Service-role key server-only.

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
delivery, Vercel deployment/cron plan. Those need Tiff's accounts.
