-- Service image uploads: public-read bucket so service photos render on the
-- public site; writes restricted to owner/staff profiles. The admin upload
-- route uses the service role after its own role check, so these policies
-- also protect any direct authenticated access.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-images', 'service-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "service images are public" on storage.objects;
create policy "service images are public"
  on storage.objects for select
  using (bucket_id = 'service-images');

drop policy if exists "owner and staff upload service images" on storage.objects;
create policy "owner and staff upload service images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'service-images'
    and exists (select 1 from profiles where id = auth.uid() and role in ('owner', 'staff'))
  );

drop policy if exists "owner and staff replace service images" on storage.objects;
create policy "owner and staff replace service images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'service-images'
    and exists (select 1 from profiles where id = auth.uid() and role in ('owner', 'staff'))
  )
  with check (
    bucket_id = 'service-images'
    and exists (select 1 from profiles where id = auth.uid() and role in ('owner', 'staff'))
  );

drop policy if exists "owner and staff delete service images" on storage.objects;
create policy "owner and staff delete service images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'service-images'
    and exists (select 1 from profiles where id = auth.uid() and role in ('owner', 'staff'))
  );
