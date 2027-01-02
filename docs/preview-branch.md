# Preview branch: owner feedback only

This branch exists only so Tiffe can preview the website and demo admin on
Vercel before Supabase, Paystack and Resend are configured.

Preview-only differences from `feat/nextjs-redesign`:

- Sample images are embedded as compressed data URIs in
  `src/data/sample-image-data.ts` because the WebP binaries are not in GitHub
  yet. The real branch expects files under `public/images/sample/`.
- `PREVIEW_DEMO_MODE=true` enables the in-memory demo adapter in a production
  build, including demo admin at `/admin/login`, sample bookings/services and
  simulated payment/notification flows. Demo data is not real and resets with
  the server instance.
- `public/robots.txt` disallows indexing and page metadata sets
  `robots: { index: false, follow: false }`.
- `vercel.json` contains no Vercel Cron entries.

Do not merge this branch into `feat/nextjs-redesign` or `main`. When real
sample/portfolio image files are committed and Supabase is configured, deploy
the real branch instead and retire this preview branch.
