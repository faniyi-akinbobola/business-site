# Tiff Beauty Studio — Booking Website Prototype

Premium booking website prototype for a beauty business offering **Makeup** and **Hair Styling**, owned by Tiff. Currency: Nigerian naira (₦). Payments: Paystack (demo mode in this prototype — no real money moves).

## Run locally

This prototype is a single self-contained `index.html` (images inlined). Either:

- Open `index.html` directly in your browser, or
- Serve it: `npx serve .` then open the local URL it prints.

## What's inside

- One central booking site: customers first choose **Makeup** or **Hair** (these entry points double as shareable deep links, e.g. for Instagram).
- Filterable service menu with naira prices, durations and 30% deposits.
- Gallery — tapping a look starts booking that service.
- 4-step booking flow: service + add-ons (live price/duration/deposit/balance updates) → date/time → customer details → demo Paystack checkout (bank transfer / card / USSD), ending in a booking reference.
- Policies shown before payment.
- Owner admin preview: today's bookings, deposits, and an editable price list that updates the site live.
- Customer "My booking" lookup by reference.

## Sample content

Services, prices, photos and reviews are **samples** to be replaced with Tiff's real ones. The checkout is a **demo** — real Paystack integration (test keys → live keys, webhook confirmation, settlement to the owner's bank account) comes once the owner's Paystack account setup is complete.

## Planned production stack

Next.js (App Router) + TypeScript, Tailwind CSS + shadcn/ui, Motion, Supabase (Postgres, Auth, Storage, row-level security), Drizzle ORM, React Hook Form + Zod, Paystack for deposits, Resend for email, deployed on Vercel.
