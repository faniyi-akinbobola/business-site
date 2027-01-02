# Owner-feedback preview branch

This branch exists only so Tiffe can review the current website design on
Vercel and make suggestions. It is not a production launch branch and should
not be merged into `feat/nextjs-redesign`.

Differences from `feat/nextjs-redesign`:

- Sample images are embedded as data URLs in `src/data/sample-image-data.ts`
  because the generated WebP binaries are not in GitHub yet.
- `vercel.json` has no cron jobs, because the preview Vercel team is on Hobby
  and the production 1-minute/5-minute schedules require Pro or an external
  scheduler.
- `public/robots.txt` disallows indexing and page metadata sets noindex.
- Booking, payment and admin APIs remain closed in a production build without
  Supabase/Paystack configuration. This preview is for visual/design feedback,
  sample services/prices and content suggestions.
