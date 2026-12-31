-- Row Level Security. Hiding /admin is not security; these policies are.
-- Service-role key (server only) bypasses RLS for webhooks/jobs/RPCs.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role in ('owner','staff')
  );
$$;

alter table profiles enable row level security;
alter table customers enable row level security;
alter table service_categories enable row level security;
alter table services enable row level security;
alter table add_ons enable row level security;
alter table service_add_ons enable row level security;
alter table resources enable row level security;
alter table business_hours enable row level security;
alter table availability_blocks enable row level security;
alter table bookings enable row level security;
alter table booking_items enable row level security;
alter table payments enable row level security;
alter table payment_status_history enable row level security;
alter table payment_allocations enable row level security;
alter table refunds enable row level security;
alter table refund_status_history enable row level security;
alter table payment_events enable row level security;
alter table notifications enable row level security;
alter table job_runs enable row level security;
alter table hold_attempts enable row level security;
alter table audit_log enable row level security;
alter table gallery_images enable row level security;
alter table site_settings enable row level security;

-- Public catalogue reads (active rows only)
create policy public_read_categories on service_categories
  for select using (is_active or public.is_admin());
create policy public_read_services on services
  for select using (is_active or public.is_admin());
create policy public_read_add_ons on add_ons
  for select using (is_active or public.is_admin());
create policy public_read_service_add_ons on service_add_ons
  for select using (true);
create policy public_read_gallery on gallery_images
  for select using (is_active or public.is_admin());
create policy public_read_settings on site_settings
  for select using (true);
create policy public_read_hours on business_hours
  for select using (true);
create policy public_read_resources on resources
  for select using (is_active or public.is_admin());

-- Profiles: own row or admin
create policy profiles_self on profiles
  for select using (id = auth.uid() or public.is_admin());

-- Customers/bookings/payments: no public access. Authenticated customers see
-- only their own rows; admins manage. Guest lookup goes through a verified
-- server endpoint (reference + email/phone), never direct table access.
create policy customers_own_or_admin on customers
  for select using (auth_user_id = auth.uid() or public.is_admin());
create policy customers_admin_write on customers
  for all using (public.is_admin()) with check (public.is_admin());

create policy bookings_own_or_admin on bookings
  for select using (
    public.is_admin()
    or customer_id in (select id from customers where auth_user_id = auth.uid())
  );
create policy bookings_admin_write on bookings
  for all using (public.is_admin()) with check (public.is_admin());

create policy booking_items_own_or_admin on booking_items
  for select using (
    public.is_admin()
    or booking_id in (
      select b.id from bookings b
      join customers c on c.id = b.customer_id
      where c.auth_user_id = auth.uid()
    )
  );
create policy booking_items_admin_write on booking_items
  for all using (public.is_admin()) with check (public.is_admin());

create policy payments_own_or_admin on payments
  for select using (
    public.is_admin()
    or booking_id in (
      select b.id from bookings b
      join customers c on c.id = b.customer_id
      where c.auth_user_id = auth.uid()
    )
  );
create policy payments_admin_write on payments
  for all using (public.is_admin()) with check (public.is_admin());

create policy allocations_admin on payment_allocations
  for select using (public.is_admin());
create policy refunds_admin on refunds
  for all using (public.is_admin()) with check (public.is_admin());
create policy payment_history_admin on payment_status_history
  for select using (public.is_admin());
create policy refund_history_admin on refund_status_history
  for select using (public.is_admin());
create policy events_admin on payment_events
  for select using (public.is_admin());
create policy notifications_admin on notifications
  for select using (public.is_admin());
create policy job_runs_admin on job_runs
  for select using (public.is_admin());
create policy hold_attempts_admin on hold_attempts
  for select using (public.is_admin());
create policy audit_admin on audit_log
  for select using (public.is_admin());
create policy blocks_admin on availability_blocks
  for all using (public.is_admin()) with check (public.is_admin());

-- Admin catalogue management
create policy admin_write_categories on service_categories
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_services on services
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_add_ons on add_ons
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_service_add_ons on service_add_ons
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_gallery on gallery_images
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_settings on site_settings
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_hours on business_hours
  for all using (public.is_admin()) with check (public.is_admin());
create policy admin_write_resources on resources
  for all using (public.is_admin()) with check (public.is_admin());
