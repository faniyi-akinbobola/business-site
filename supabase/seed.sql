-- SAMPLE seed data for local development only. Replace with Tiffe's real
-- services, prices and hours before launch. Mirrors src/data/catalogue.ts.
insert into service_categories (slug, name, sort_order) values
  ('hair', 'Hair', 1), ('makeup', 'Makeup', 2)
on conflict (slug) do nothing;

insert into resources (name) values ('Tiffe')
on conflict do nothing;

insert into site_settings (key, value) values
  ('hold_duration', '{"minutes": 30}'::jsonb),
  ('cancellation_policy', '{"free_cancel_hours": 48, "free_reschedules": 1}'::jsonb)
on conflict (key) do nothing;

insert into services (category_id, slug, name, description, price_kobo, duration_minutes,
                      prep_buffer_minutes, cleanup_buffer_minutes, deposit_type, deposit_value)
select c.id, s.slug, s.name, 'Sample service — replace before launch.',
       s.price, s.duration, s.prep, 15, 'percentage', 30
from service_categories c
join (values
  ('hair', 'sample-knotless-braids', 'Knotless Braids', 4500000, 240, 0),
  ('hair', 'sample-silk-press', 'Silk Press', 2500000, 120, 0),
  ('hair', 'sample-wig-install', 'Wig Install', 3500000, 150, 0),
  ('hair', 'sample-natural-styling', 'Natural Hair Styling', 2000000, 105, 0),
  ('makeup', 'sample-soft-glam', 'Soft Glam', 3000000, 90, 0),
  ('makeup', 'sample-bridal-glam', 'Bridal Glam', 8000000, 150, 15),
  ('makeup', 'sample-full-glam', 'Full Glam', 4000000, 105, 0),
  ('makeup', 'sample-photoshoot-makeup', 'Photoshoot Makeup', 3500000, 90, 0)
) as s(cat, slug, name, price, duration, prep) on s.cat = c.slug
on conflict (slug) do nothing;
