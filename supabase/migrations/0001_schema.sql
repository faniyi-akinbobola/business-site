-- Phase 1 foundation schema. Money is always integer kobo. Times are timestamptz (UTC),
-- displayed in Africa/Lagos by the application.
do $$ begin
  create extension if not exists pgcrypto;
exception when others then
  raise notice 'pgcrypto unavailable (local test Postgres); built-in sha256() is used instead';
end $$;
create extension if not exists btree_gist;

create type booking_status as enum (
  'held','confirmed','expired','cancelled','completed','no_show',
  'recovery_pending','payment_conflict'
);
create type payment_status as enum (
  'initiated','pending','succeeded','succeeded_unapplied','failed','abandoned',
  'refund_pending','refunded','partially_refunded'
);
create type event_status as enum ('received','processing','processed','failed','dead_letter');
create type notification_status as enum ('pending','processing','sent','failed','dead_letter');
create type refund_status as enum ('queued','processing','succeeded','failed','dead_letter');

create table profiles (
  id uuid primary key, -- = auth.users.id
  role text not null check (role in ('owner','staff','customer')),
  display_name text,
  created_at timestamptz not null default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  full_name text not null,
  email_normalized text not null,
  phone_normalized text not null,
  created_at timestamptz not null default now()
);
create index customers_email_idx on customers (email_normalized);
create index customers_phone_idx on customers (phone_normalized);

create table service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references service_categories(id),
  slug text not null unique,
  name text not null,
  description text,
  price_kobo bigint not null check (price_kobo >= 0),
  duration_minutes int not null check (duration_minutes > 0),
  prep_buffer_minutes int not null default 0 check (prep_buffer_minutes >= 0),
  cleanup_buffer_minutes int not null default 0 check (cleanup_buffer_minutes >= 0),
  deposit_type text not null default 'percentage' check (deposit_type in ('percentage','fixed')),
  deposit_value int not null default 30 check (deposit_value >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table add_ons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price_kobo bigint not null check (price_kobo >= 0),
  extra_minutes int not null default 0 check (extra_minutes >= 0),
  is_active boolean not null default true
);

create table service_add_ons (
  service_id uuid not null references services(id) on delete cascade,
  add_on_id uuid not null references add_ons(id) on delete cascade,
  primary key (service_id, add_on_id)
);

-- Who/what gets booked. MVP: one resource (Tiffe). Schema supports more artists later.
create table resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true
);

create table business_hours (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references resources(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0 = Sunday, Africa/Lagos
  opens_at time not null,
  closes_at time not null,
  check (closes_at > opens_at)
);

create table availability_blocks (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references resources(id) on delete cascade,
  blocked_range tstzrange not null,
  reason text,
  created_at timestamptz not null default now()
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid not null references customers(id),
  resource_id uuid not null references resources(id),
  status booking_status not null default 'held',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Reserved range includes prep/cleanup buffers; this is what blocks availability.
  reserved_range tstzrange not null,
  hold_expires_at timestamptz,
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  deposit_due_kobo bigint not null check (deposit_due_kobo >= 0),
  -- Convenience marker only. The financial truth is payment_allocations.
  deposit_paid_at timestamptz,
  recovery_deadline_at timestamptz,
  intake jsonb not null default '{}'::jsonb,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Database-level overlap prevention: no two blocking bookings for one resource
  -- may overlap in reserved time, under any concurrency.
  constraint bookings_no_overlap exclude using gist (
    resource_id with =,
    reserved_range with &&
  ) where (status in ('held','confirmed'))
);
create index bookings_customer_idx on bookings (customer_id);
create index bookings_status_hold_idx on bookings (status, hold_expires_at);

create table booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  service_id uuid references services(id),
  -- Snapshots: later price edits never rewrite booking history.
  service_name text not null,
  category_slug text not null,
  price_kobo bigint not null,
  deposit_kobo bigint not null,
  duration_minutes int not null,
  add_ons_snapshot jsonb not null default '[]'::jsonb
);
create index booking_items_booking_idx on booking_items (booking_id);

-- Immutable financial records. Core fields cannot change after insert (trigger below);
-- status transitions are appended to payment_status_history.
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  provider text not null default 'paystack' check (provider in ('paystack','manual')),
  reference text not null unique,
  provider_transaction_id text unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  channel text,
  status payment_status not null default 'initiated',
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on payments (booking_id);
create index payments_status_idx on payments (status, created_at);

create table payment_status_history (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id),
  from_status payment_status,
  to_status payment_status not null,
  reason text,
  created_at timestamptz not null default now()
);

-- Immutable allocation ledger: how much of a payment was applied to a booking,
-- for what purpose. A booking's deposit can be allocated exactly once.
create table payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id),
  booking_id uuid not null references bookings(id),
  purpose text not null check (purpose in ('deposit','balance')),
  amount_kobo bigint not null check (amount_kobo > 0),
  created_at timestamptz not null default now(),
  unique (payment_id, booking_id, purpose)
);
create unique index payment_allocations_one_deposit_per_booking
  on payment_allocations (booking_id) where (purpose = 'deposit');

create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id),
  booking_id uuid references bookings(id),
  amount_kobo bigint not null check (amount_kobo > 0),
  reason text not null,
  status refund_status not null default 'queued',
  provider_refund_id text,
  attempt_count int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One automatic refund queue entry per payment+reason; retries update the row.
  unique (payment_id, reason)
);

create table refund_status_history (
  id uuid primary key default gen_random_uuid(),
  refund_id uuid not null references refunds(id),
  from_status refund_status,
  to_status refund_status not null,
  reason text,
  created_at timestamptz not null default now()
);

-- Webhook inbox: retry-safe processing states, atomic claiming with leases.
create table payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'paystack',
  event_type text not null,
  event_key text not null, -- provider:event_type:reference (unique below)
  reference text,
  payload jsonb not null,
  signature_scheme text check (signature_scheme in ('paystack-signature','legacy')),
  status event_status not null default 'received',
  attempt_count int not null default 0,
  next_retry_at timestamptz not null default now(),
  lease_owner text,
  lease_expires_at timestamptz,
  claim_token uuid,
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_key)
);
create index payment_events_claim_idx on payment_events (status, next_retry_at);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  recipient text not null,
  channel text not null check (channel in ('email','whatsapp','sms')),
  template text not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  status notification_status not null default 'pending',
  attempt_count int not null default 0,
  next_retry_at timestamptz not null default now(),
  lease_owner text,
  lease_expires_at timestamptz,
  claim_token uuid,
  last_error text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table job_runs (
  id uuid primary key default gen_random_uuid(),
  job_name text not null,
  window_key text not null,
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  detail jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (job_name, window_key)
);

-- Hold-abuse accounting. Identifiers are normalized email/phone, stored hashed.
create table hold_attempts (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null,
  phone_hash text not null,
  booking_id uuid references bookings(id),
  outcome text not null check (outcome in ('created','rejected_limit','expired_unpaid','paid')),
  created_at timestamptz not null default now()
);
create index hold_attempts_email_idx on hold_attempts (email_hash, created_at);
create index hold_attempts_phone_idx on hold_attempts (phone_hash, created_at);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table gallery_images (
  id uuid primary key default gen_random_uuid(),
  category_slug text check (category_slug in ('hair','makeup')),
  storage_path text not null,
  alt_text text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Immutability guards -------------------------------------------------------
create or replace function forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'immutable record: % on % is not allowed', tg_op, tg_table_name;
end $$;

create trigger payment_allocations_immutable
  before update or delete on payment_allocations
  for each row execute function forbid_mutation();
create trigger payment_status_history_immutable
  before update or delete on payment_status_history
  for each row execute function forbid_mutation();
create trigger refund_status_history_immutable
  before update or delete on refund_status_history
  for each row execute function forbid_mutation();
create trigger audit_log_immutable
  before update or delete on audit_log
  for each row execute function forbid_mutation();

create or replace function guard_payment_core_fields() returns trigger
language plpgsql as $$
begin
  if new.booking_id <> old.booking_id
     or new.reference <> old.reference
     or new.amount_kobo <> old.amount_kobo
     or new.currency <> old.currency
     or new.provider <> old.provider then
    raise exception 'payment core fields are immutable';
  end if;
  if new.status <> old.status then
    insert into payment_status_history (payment_id, from_status, to_status)
    values (old.id, old.status, new.status);
  end if;
  return new;
end $$;
create trigger payments_guard before update on payments
  for each row execute function guard_payment_core_fields();

create or replace function guard_refund_core_fields() returns trigger
language plpgsql as $$
begin
  if new.payment_id <> old.payment_id or new.amount_kobo <> old.amount_kobo then
    raise exception 'refund core fields are immutable';
  end if;
  if new.status <> old.status then
    insert into refund_status_history (refund_id, from_status, to_status)
    values (old.id, old.status, new.status);
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger refunds_guard before update on refunds
  for each row execute function guard_refund_core_fields();
