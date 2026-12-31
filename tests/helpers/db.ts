import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");

/** Real Postgres (WASM) with the actual migrations applied. */
export async function createTestDb() {
  const db = new PGlite({ extensions: { btree_gist } });
  // Supabase provides the auth schema; stub it for local tests.
  await db.exec(`
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid
      language sql stable as $$ select null::uuid $$;
  `);
  for (const file of ["0001_schema.sql", "0002_rls.sql", "0003_rpcs.sql"]) {
    await db.exec(readFileSync(path.join(root, "supabase/migrations", file), "utf8"));
  }
  await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
  return db;
}

export async function seedIds(db: PGlite) {
  const resource = await db.query<{ id: string }>("select id from resources limit 1");
  const services = await db.query<{ id: string; slug: string; price_kobo: string }>(
    "select id, slug, price_kobo from services order by slug",
  );
  return { resourceId: resource.rows[0].id, services: services.rows };
}

export function futureSaturday(hourUtc = 9): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d;
}

export async function createHold(
  db: PGlite,
  opts: {
    email: string;
    phone: string;
    resourceId: string;
    serviceId: string;
    startsAt: Date;
    name?: string;
  },
) {
  const res = await db.query<{
    booking_id: string;
    booking_reference: string;
    deposit_due_kobo: string;
    hold_expires_at: string;
  }>(
    `select * from create_booking_hold($1,$2,$3,$4,$5,$6::jsonb)`,
    [
      opts.name ?? "Test Customer",
      opts.email,
      opts.phone,
      opts.resourceId,
      opts.startsAt.toISOString(),
      JSON.stringify([{ service_id: opts.serviceId, add_on_ids: [] }]),
    ],
  );
  return res.rows[0];
}

export async function insertPayment(
  db: PGlite,
  bookingId: string,
  reference: string,
  amountKobo: number,
) {
  await db.query(
    `insert into payments (booking_id, reference, amount_kobo, status)
     values ($1,$2,$3,'pending')`,
    [bookingId, reference, amountKobo],
  );
}

export async function confirmPayment(
  db: PGlite,
  reference: string,
  amountKobo: number,
  currency = "NGN",
) {
  const res = await db.query<{ confirm_booking_payment: string }>(
    `select confirm_booking_payment($1,$2,$3,'card',null)`,
    [reference, amountKobo, currency],
  );
  return res.rows[0].confirm_booking_payment;
}
