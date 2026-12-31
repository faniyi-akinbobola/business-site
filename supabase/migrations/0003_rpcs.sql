-- Transactional domain operations. All booking/payment state changes that must
-- be race-safe live here, not in application code.

create or replace function public.hash_identifier(p_value text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(lower(trim(p_value)), 'UTF8')), 'hex');
$$;

create or replace function public.enqueue_notification(
  p_booking_id uuid, p_recipient text, p_channel text, p_template text,
  p_dedupe_key text, p_payload jsonb default '{}'::jsonb
) returns void language sql as $$
  insert into notifications (booking_id, recipient, channel, template, dedupe_key, payload)
  values (p_booking_id, p_recipient, p_channel, p_template, p_dedupe_key, p_payload)
  on conflict (dedupe_key) do nothing;
$$;

create or replace function public.expire_holds() returns int
language plpgsql as $$
declare v_count int;
begin
  with expired as (
    update bookings set status = 'expired', updated_at = now()
    where status = 'held' and hold_expires_at <= now()
    returning id, customer_id
  ), logged as (
    insert into hold_attempts (email_hash, phone_hash, booking_id, outcome)
    select public.hash_identifier(c.email_normalized),
           public.hash_identifier(c.phone_normalized), e.id, 'expired_unpaid'
    from expired e join customers c on c.id = e.customer_id
    returning 1
  )
  select count(*) into v_count from expired;
  return v_count;
end $$;

-- Create a booking hold atomically: expire stale holds, enforce hold limits
-- independently per normalized email AND per normalized phone (changing one
-- identifier cannot bypass the other), price from the database, insert
-- booking + item snapshots. Overlap is ultimately rejected by the exclusion
-- constraint even if every check above races.
create or replace function public.create_booking_hold(
  p_full_name text,
  p_email text,          -- normalized by caller (lowercase, trimmed)
  p_phone text,          -- normalized by caller (+234...)
  p_resource_id uuid,
  p_starts_at timestamptz,
  p_items jsonb          -- [{"service_id": uuid, "add_on_ids": [uuid]}]
) returns table (booking_id uuid, booking_reference text, deposit_due_kobo bigint, hold_expires_at timestamptz)
language plpgsql as $$
declare
  v_email_hash text := public.hash_identifier(p_email);
  v_phone_hash text := public.hash_identifier(p_phone);
  v_hold_minutes int;
  v_customer_id uuid;
  v_booking_id uuid;
  v_reference text;
  v_subtotal bigint := 0;
  v_deposit bigint := 0;
  v_duration int := 0;
  v_prep int := 0;
  v_cleanup int := 0;
  v_item jsonb;
  v_service services%rowtype;
  v_addon add_ons%rowtype;
  v_item_price bigint;
  v_item_deposit bigint;
  v_item_duration int;
  v_addons_snapshot jsonb;
  v_ends timestamptz;
  v_reserved tstzrange;
begin
  -- Serialize hold creation per resource and per identifier.
  perform pg_advisory_xact_lock(hashtext('resource:' || p_resource_id::text));
  perform pg_advisory_xact_lock(hashtext('email:' || v_email_hash));
  perform pg_advisory_xact_lock(hashtext('phone:' || v_phone_hash));

  perform public.expire_holds();

  select coalesce((value ->> 'minutes')::int, 30) into v_hold_minutes
  from site_settings where key = 'hold_duration';
  v_hold_minutes := coalesce(v_hold_minutes, 30);

  -- Independent active-hold limits: email and phone checked separately.
  if (select count(*) from bookings b join customers c on c.id = b.customer_id
      where b.status = 'held' and b.hold_expires_at > now()
        and c.email_normalized = p_email) >= 2 then
    raise exception 'hold_limit_email';
  end if;
  if (select count(*) from bookings b join customers c on c.id = b.customer_id
      where b.status = 'held' and b.hold_expires_at > now()
        and c.phone_normalized = p_phone) >= 2 then
    raise exception 'hold_limit_phone';
  end if;
  -- Creation rate per identifier, independently.
  if (select count(*) from hold_attempts
      where email_hash = v_email_hash and outcome = 'created'
        and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'hold_rate_email';
  end if;
  if (select count(*) from hold_attempts
      where phone_hash = v_phone_hash and outcome = 'created'
        and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'hold_rate_phone';
  end if;
  -- Cooldown after repeated expired unpaid holds, per identifier.
  if (select count(*) from hold_attempts
      where email_hash = v_email_hash and outcome = 'expired_unpaid'
        and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'hold_cooldown_email';
  end if;
  if (select count(*) from hold_attempts
      where phone_hash = v_phone_hash and outcome = 'expired_unpaid'
        and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'hold_cooldown_phone';
  end if;

  if p_starts_at <= now() then
    raise exception 'starts_at_in_past';
  end if;

  -- Price and duration from the database, never from the client.
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_service from services
    where id = (v_item ->> 'service_id')::uuid and is_active;
    if not found then raise exception 'service_not_available'; end if;
    v_item_price := v_service.price_kobo;
    v_item_duration := v_service.duration_minutes;
    v_addons_snapshot := '[]'::jsonb;
    for v_addon in
      select a.* from add_ons a
      where a.id in (select (jsonb_array_elements_text(
              coalesce(v_item -> 'add_on_ids', '[]'::jsonb)))::uuid)
        and a.is_active
    loop
      v_item_price := v_item_price + v_addon.price_kobo;
      v_item_duration := v_item_duration + v_addon.extra_minutes;
      v_addons_snapshot := v_addons_snapshot || jsonb_build_object(
        'id', v_addon.id, 'name', v_addon.name,
        'price_kobo', v_addon.price_kobo, 'extra_minutes', v_addon.extra_minutes);
    end loop;
    v_item_deposit := case when v_service.deposit_type = 'fixed'
      then least(v_service.deposit_value::bigint, v_item_price)
      else round(v_item_price * v_service.deposit_value / 100.0)::bigint end;
    v_subtotal := v_subtotal + v_item_price;
    v_deposit := v_deposit + v_item_deposit;
    v_duration := v_duration + v_item_duration;
    v_prep := greatest(v_prep, v_service.prep_buffer_minutes);
    v_cleanup := greatest(v_cleanup, v_service.cleanup_buffer_minutes);
  end loop;
  if v_duration = 0 then raise exception 'no_services'; end if;

  v_ends := p_starts_at + make_interval(mins => v_duration);
  v_reserved := tstzrange(p_starts_at - make_interval(mins => v_prep),
                          v_ends + make_interval(mins => v_cleanup), '[)');

  if exists (select 1 from availability_blocks
             where resource_id = p_resource_id and blocked_range && v_reserved) then
    raise exception 'slot_blocked';
  end if;

  select id into v_customer_id from customers
  where email_normalized = p_email and phone_normalized = p_phone
  order by created_at limit 1;
  if v_customer_id is null then
    insert into customers (full_name, email_normalized, phone_normalized)
    values (p_full_name, p_email, p_phone) returning id into v_customer_id;
  end if;

  v_reference := 'TBS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into bookings (reference, customer_id, resource_id, status, starts_at, ends_at,
                        reserved_range, hold_expires_at, subtotal_kobo, deposit_due_kobo)
  values (v_reference, v_customer_id, p_resource_id, 'held', p_starts_at, v_ends,
          v_reserved, now() + make_interval(mins => v_hold_minutes), v_subtotal, v_deposit)
  returning id into v_booking_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_service from services where id = (v_item ->> 'service_id')::uuid;
    v_item_price := v_service.price_kobo;
    v_item_duration := v_service.duration_minutes;
    v_addons_snapshot := '[]'::jsonb;
    for v_addon in
      select a.* from add_ons a
      where a.id in (select (jsonb_array_elements_text(
              coalesce(v_item -> 'add_on_ids', '[]'::jsonb)))::uuid)
    loop
      v_item_price := v_item_price + v_addon.price_kobo;
      v_item_duration := v_item_duration + v_addon.extra_minutes;
      v_addons_snapshot := v_addons_snapshot || jsonb_build_object(
        'id', v_addon.id, 'name', v_addon.name,
        'price_kobo', v_addon.price_kobo, 'extra_minutes', v_addon.extra_minutes);
    end loop;
    v_item_deposit := case when v_service.deposit_type = 'fixed'
      then least(v_service.deposit_value::bigint, v_item_price)
      else round(v_item_price * v_service.deposit_value / 100.0)::bigint end;
    insert into booking_items (booking_id, service_id, service_name, category_slug,
                               price_kobo, deposit_kobo, duration_minutes, add_ons_snapshot)
    values (v_booking_id, v_service.id, v_service.name,
            (select slug from service_categories where id = v_service.category_id),
            v_item_price, v_item_deposit, v_item_duration, v_addons_snapshot);
  end loop;

  insert into hold_attempts (email_hash, phone_hash, booking_id, outcome)
  values (v_email_hash, v_phone_hash, v_booking_id, 'created');
  insert into audit_log (actor, action, entity_type, entity_id)
  values ('customer', 'hold_created', 'booking', v_booking_id::text);

  return query select v_booking_id, v_reference, v_deposit,
                      now() + make_interval(mins => v_hold_minutes);
end $$;

-- Confirm a verified successful payment. Idempotent: reprocessing the same
-- payment is a no-op. Duplicate successful payments are recorded unapplied
-- and queued for refund; the deposit allocation happens exactly once
-- (unique partial index on payment_allocations).
create or replace function public.confirm_booking_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_channel text default null,
  p_provider_transaction_id text default null
) returns text
language plpgsql as $$
declare
  v_payment payments%rowtype;
  v_booking bookings%rowtype;
  v_customer customers%rowtype;
  v_slot_free boolean;
begin
  select * into v_payment from payments where reference = p_reference for update;
  if not found then return 'payment_not_found'; end if;
  select * into v_booking from bookings where id = v_payment.booking_id for update;
  select * into v_customer from customers where id = v_booking.customer_id;

  -- Idempotent reprocessing.
  if exists (select 1 from payment_allocations where payment_id = v_payment.id) then
    return 'already_applied';
  end if;
  if v_payment.status in ('refunded','partially_refunded') then
    return 'already_refunded';
  end if;

  -- Wrong amount/currency never confirms.
  if p_currency <> 'NGN' or p_amount_kobo <> v_booking.deposit_due_kobo then
    update payments set status = 'succeeded_unapplied', channel = p_channel,
      provider_transaction_id = coalesce(p_provider_transaction_id, provider_transaction_id),
      paid_at = coalesce(paid_at, now())
    where id = v_payment.id;
    insert into refunds (payment_id, booking_id, amount_kobo, reason)
    values (v_payment.id, v_booking.id, p_amount_kobo, 'wrong_amount')
    on conflict (payment_id, reason) do nothing;
    perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
      'payment_problem', 'payment_problem:' || v_payment.id::text);
    return 'wrong_amount';
  end if;

  -- Deposit already allocated by another payment: this is a duplicate.
  if exists (select 1 from payment_allocations
             where booking_id = v_booking.id and purpose = 'deposit') then
    update payments set status = 'succeeded_unapplied', channel = p_channel,
      provider_transaction_id = coalesce(p_provider_transaction_id, provider_transaction_id),
      paid_at = coalesce(paid_at, now())
    where id = v_payment.id;
    insert into refunds (payment_id, booking_id, amount_kobo, reason)
    values (v_payment.id, v_booking.id, p_amount_kobo, 'duplicate_payment')
    on conflict (payment_id, reason) do nothing;
    perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
      'duplicate_payment_refund', 'duplicate_payment:' || v_payment.id::text);
    return 'duplicate_unapplied';
  end if;

  perform public.expire_holds();
  select * into v_booking from bookings where id = v_booking.id for update;

  if v_booking.status = 'held' and v_booking.hold_expires_at > now() then
    insert into payment_allocations (payment_id, booking_id, purpose, amount_kobo)
    values (v_payment.id, v_booking.id, 'deposit', p_amount_kobo);
    update payments set status = 'succeeded', channel = p_channel,
      provider_transaction_id = coalesce(p_provider_transaction_id, provider_transaction_id),
      paid_at = coalesce(paid_at, now()) where id = v_payment.id;
    update bookings set status = 'confirmed', deposit_paid_at = now(), updated_at = now()
    where id = v_booking.id;
    perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
      'booking_confirmed', 'booking_confirmed:' || v_booking.id::text);
    perform public.enqueue_notification(v_booking.id, 'owner', 'email',
      'owner_new_booking', 'owner_new_booking:' || v_booking.id::text);
    return 'confirmed';
  end if;

  -- Late payment: hold expired (or booking otherwise not held).
  if v_booking.starts_at <= now() then
    update payments set status = 'succeeded_unapplied', paid_at = coalesce(paid_at, now())
    where id = v_payment.id;
    update bookings set status = 'payment_conflict', updated_at = now() where id = v_booking.id;
    insert into refunds (payment_id, booking_id, amount_kobo, reason)
    values (v_payment.id, v_booking.id, p_amount_kobo, 'late_payment_past_appointment')
    on conflict (payment_id, reason) do nothing;
    return 'late_past_appointment_refund_queued';
  end if;

  select not exists (
    select 1 from bookings other
    where other.resource_id = v_booking.resource_id
      and other.id <> v_booking.id
      and other.status in ('held','confirmed')
      and (other.status = 'confirmed' or other.hold_expires_at > now())
      and other.reserved_range && v_booking.reserved_range
  ) into v_slot_free;

  if v_slot_free then
    begin
      update bookings set status = 'confirmed', deposit_paid_at = now(), updated_at = now()
      where id = v_booking.id;
    exception when exclusion_violation then
      v_slot_free := false;
    end;
  end if;

  if v_slot_free then
    insert into payment_allocations (payment_id, booking_id, purpose, amount_kobo)
    values (v_payment.id, v_booking.id, 'deposit', p_amount_kobo);
    update payments set status = 'succeeded', channel = p_channel,
      paid_at = coalesce(paid_at, now()) where id = v_payment.id;
    perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
      'booking_confirmed', 'booking_confirmed:' || v_booking.id::text);
    perform public.enqueue_notification(v_booking.id, 'owner', 'email',
      'owner_new_booking', 'owner_new_booking:' || v_booking.id::text);
    return 'late_recovered';
  end if;

  -- Slot taken: offer alternatives before refunding.
  update payments set status = 'succeeded_unapplied', channel = p_channel,
    paid_at = coalesce(paid_at, now()) where id = v_payment.id;
  update bookings set status = 'recovery_pending',
    recovery_deadline_at = least(now() + interval '12 hours',
                                 greatest(now() + interval '30 minutes',
                                          v_booking.starts_at - interval '2 hours')),
    updated_at = now()
  where id = v_booking.id;
  perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
    'late_payment_alternatives', 'late_payment_alternatives:' || v_booking.id::text);
  perform public.enqueue_notification(v_booking.id, 'owner', 'email',
    'owner_late_payment', 'owner_late_payment:' || v_booking.id::text);
  return 'recovery_pending';
end $$;

-- Transactional alternative-slot selection: recheck availability and
-- atomically reserve the new slot (exclusion constraint is the backstop)
-- before applying the previously unapplied payment.
create or replace function public.recover_late_payment(
  p_booking_id uuid,
  p_new_starts_at timestamptz
) returns text
language plpgsql as $$
declare
  v_booking bookings%rowtype;
  v_payment payments%rowtype;
  v_duration interval;
  v_prep interval;
  v_reserved_span interval;
  v_new_reserved tstzrange;
  v_customer customers%rowtype;
begin
  select * into v_booking from bookings where id = p_booking_id for update;
  if not found then return 'booking_not_found'; end if;
  if v_booking.status <> 'recovery_pending' then return 'not_in_recovery'; end if;
  if v_booking.recovery_deadline_at <= now() then return 'recovery_deadline_passed'; end if;
  if p_new_starts_at <= now() then return 'starts_at_in_past'; end if;

  perform pg_advisory_xact_lock(hashtext('resource:' || v_booking.resource_id::text));
  perform public.expire_holds();

  v_duration := v_booking.ends_at - v_booking.starts_at;
  v_prep := v_booking.starts_at - lower(v_booking.reserved_range);
  v_reserved_span := upper(v_booking.reserved_range) - lower(v_booking.reserved_range);
  v_new_reserved := tstzrange(p_new_starts_at - v_prep,
                              p_new_starts_at - v_prep + v_reserved_span, '[)');

  if exists (select 1 from availability_blocks
             where resource_id = v_booking.resource_id
               and blocked_range && v_new_reserved) then
    return 'slot_blocked';
  end if;
  if exists (select 1 from bookings other
             where other.resource_id = v_booking.resource_id
               and other.id <> v_booking.id
               and other.status in ('held','confirmed')
               and (other.status = 'confirmed' or other.hold_expires_at > now())
               and other.reserved_range && v_new_reserved) then
    return 'slot_taken';
  end if;

  select * into v_payment from payments
  where booking_id = v_booking.id and status = 'succeeded_unapplied'
  order by created_at limit 1 for update;
  if not found then return 'no_unapplied_payment'; end if;

  begin
    update bookings set starts_at = p_new_starts_at,
      ends_at = p_new_starts_at + v_duration,
      reserved_range = v_new_reserved,
      status = 'confirmed', deposit_paid_at = now(), updated_at = now()
    where id = v_booking.id;
  exception when exclusion_violation then
    return 'slot_taken';
  end;

  insert into payment_allocations (payment_id, booking_id, purpose, amount_kobo)
  values (v_payment.id, v_booking.id, 'deposit', v_payment.amount_kobo);
  update payments set status = 'succeeded' where id = v_payment.id;

  select * into v_customer from customers where id = v_booking.customer_id;
  perform public.enqueue_notification(v_booking.id, v_customer.email_normalized, 'email',
    'booking_confirmed', 'booking_confirmed:' || v_booking.id::text);
  perform public.enqueue_notification(v_booking.id, 'owner', 'email',
    'owner_new_booking', 'owner_new_booking:' || v_booking.id::text);
  return 'recovered';
end $$;

-- Recovery deadline / decline: refund the unapplied payment.
create or replace function public.expire_recoveries() returns int
language plpgsql as $$
declare v_count int := 0; v_booking bookings%rowtype; v_payment payments%rowtype;
begin
  for v_booking in
    select * from bookings
    where status = 'recovery_pending' and recovery_deadline_at <= now()
    for update skip locked
  loop
    update bookings set status = 'expired', updated_at = now() where id = v_booking.id;
    for v_payment in
      select * from payments
      where booking_id = v_booking.id and status = 'succeeded_unapplied'
    loop
      insert into refunds (payment_id, booking_id, amount_kobo, reason)
      values (v_payment.id, v_booking.id, v_payment.amount_kobo, 'recovery_deadline')
      on conflict (payment_id, reason) do nothing;
    end loop;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Webhook inbox claiming: atomic claim, lease, claim token. Conditional
-- completion means an expired lease holder cannot complete an event that
-- another worker has since claimed.
create or replace function public.claim_payment_events(
  p_worker text, p_limit int default 20, p_lease_seconds int default 120
) returns setof payment_events
language plpgsql as $$
declare v_token uuid := gen_random_uuid();
begin
  return query
  update payment_events e set
    status = 'processing', lease_owner = p_worker,
    lease_expires_at = now() + make_interval(secs => p_lease_seconds),
    claim_token = v_token
  where e.id in (
    select id from payment_events
    where (status in ('received','failed') and next_retry_at <= now())
       or (status = 'processing' and lease_expires_at <= now())
    order by received_at
    limit p_limit
    for update skip locked
  )
  returning e.*;
end $$;

create or replace function public.complete_payment_event(p_id uuid, p_claim_token uuid)
returns boolean language plpgsql as $$
declare v_rows int;
begin
  update payment_events set status = 'processed', processed_at = now(),
    lease_owner = null, lease_expires_at = null
  where id = p_id and claim_token = p_claim_token
    and status = 'processing' and lease_expires_at > now();
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

create or replace function public.fail_payment_event(
  p_id uuid, p_claim_token uuid, p_error text
) returns boolean language plpgsql as $$
declare v_rows int;
begin
  update payment_events set
    attempt_count = attempt_count + 1,
    status = case when attempt_count + 1 >= 8 then 'dead_letter'::event_status
                  else 'failed'::event_status end,
    next_retry_at = now() + make_interval(mins => least(power(2, attempt_count + 1)::int, 60)),
    last_error = p_error, lease_owner = null, lease_expires_at = null
  where id = p_id and claim_token = p_claim_token
    and status = 'processing' and lease_expires_at > now();
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

create or replace function public.claim_notifications(
  p_worker text, p_limit int default 50, p_lease_seconds int default 120
) returns setof notifications
language plpgsql as $$
declare v_token uuid := gen_random_uuid();
begin
  return query
  update notifications n set
    status = 'processing', lease_owner = p_worker,
    lease_expires_at = now() + make_interval(secs => p_lease_seconds),
    claim_token = v_token
  where n.id in (
    select id from notifications
    where ((status in ('pending','failed') and next_retry_at <= now())
       or (status = 'processing' and lease_expires_at <= now()))
      and scheduled_for <= now()
    order by created_at
    limit p_limit
    for update skip locked
  )
  returning n.*;
end $$;

create or replace function public.complete_notification(p_id uuid, p_claim_token uuid)
returns boolean language plpgsql as $$
declare v_rows int;
begin
  update notifications set status = 'sent', sent_at = now(),
    lease_owner = null, lease_expires_at = null
  where id = p_id and claim_token = p_claim_token
    and status = 'processing' and lease_expires_at > now();
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

create or replace function public.fail_notification(
  p_id uuid, p_claim_token uuid, p_error text
) returns boolean language plpgsql as $$
declare v_rows int;
begin
  update notifications set
    attempt_count = attempt_count + 1,
    status = case when attempt_count + 1 >= 8 then 'dead_letter'::notification_status
                  else 'failed'::notification_status end,
    next_retry_at = now() + make_interval(mins => least(power(2, attempt_count + 1)::int, 60)),
    last_error = p_error, lease_owner = null, lease_expires_at = null
  where id = p_id and claim_token = p_claim_token
    and status = 'processing' and lease_expires_at > now();
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;
