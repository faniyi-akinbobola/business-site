-- SAMPLE seed data for local development only. Replace with Tiff's real
-- services, prices and hours before launch.
insert into service_categories (slug, name, sort_order) values
  ('hair', 'Hair', 1), ('makeup', 'Makeup', 2)
on conflict (slug) do nothing;

insert into resources (name) values ('Tiff')
on conflict do nothing;

insert into site_settings (key, value) values
  ('hold_duration', '{"minutes": 30}'::jsonb),
  ('cancellation_policy', '{"free_cancel_hours": 48, "free_reschedules": 1}'::jsonb)
on conflict (key) do nothing;

insert into services (category_id, slug, name, description, price_kobo, duration_minutes,
                      prep_buffer_minutes, cleanup_buffer_minutes, deposit_type, deposit_value)
select c.id, s.slug, s.name, 'Sample service — replace before launch.',
       s.price, s.duration, 0, 15, 'percentage', 30
from service_categories c
join (values
  ('hair', 'sample-knotless-braids', 'Sample Knotless Braids', 4500000, 240),
  ('hair', 'sample-silk-press', 'Sample Silk Press', 2500000, 120),
  ('makeup', 'sample-soft-glam', 'Sample Soft Glam', 3000000, 90),
  ('makeup', 'sample-bridal-glam', 'Sample Bridal Glam', 8000000, 150)
) as s(cat, slug, name, price, duration) on s.cat = c.slug
on conflict (slug) do nothing;
