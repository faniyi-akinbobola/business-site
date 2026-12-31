import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb, seedIds, futureSaturday, createHold, insertPayment, confirmPayment } from "./helpers/db";

let db: PGlite;
let resourceId: string;
let hairId: string; // sample silk press, 120 min, ₦25,000, 30% deposit = 750000 kobo
const DEPOSIT = 750_000;

beforeAll(async () => {
  db = await createTestDb();
  const seed = await seedIds(db);
  resourceId = seed.resourceId;
  hairId = seed.services.find((s) => s.slug === "sample-silk-press")!.id;
});

const at = (h: number) => futureSaturday(h);

describe("holds and overlap prevention", () => {
  it("rejects overlapping holds at the database level", async () => {
    await createHold(db, { email: "a@example.com", phone: "+2348011111111", resourceId, serviceId: hairId, startsAt: at(9) });
    await expect(
      createHold(db, { email: "b@example.com", phone: "+2348022222222", resourceId, serviceId: hairId, startsAt: at(10) }),
    ).rejects.toThrow(/bookings_no_overlap|exclusion/i);
  });

  it("expired hold frees the slot", async () => {
    const hold = await createHold(db, { email: "c@example.com", phone: "+2348033333333", resourceId, serviceId: hairId, startsAt: at(13) });
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id = $1`, [hold.booking_id]);
    const next = await createHold(db, { email: "d@example.com", phone: "+2348044444444", resourceId, serviceId: hairId, startsAt: at(13) });
    expect(next.booking_id).toBeTruthy();
    const old = await db.query<{ status: string }>(`select status from bookings where id=$1`, [hold.booking_id]);
    expect(old.rows[0].status).toBe("expired");
  });

  it("enforces hold limits independently per email and per phone", async () => {
    // Two active holds for e@example.com / +2348055555555
    await createHold(db, { email: "e@example.com", phone: "+2348055555555", resourceId, serviceId: hairId, startsAt: at(16) });
    const sunday = at(9); sunday.setUTCDate(sunday.getUTCDate() + 1);
    await createHold(db, { email: "e@example.com", phone: "+2348055555555", resourceId, serviceId: hairId, startsAt: sunday });
    const monday = at(9); monday.setUTCDate(monday.getUTCDate() + 2);
    // Changing only the phone does not bypass the email limit.
    await expect(
      createHold(db, { email: "e@example.com", phone: "+2348099999999", resourceId, serviceId: hairId, startsAt: monday }),
    ).rejects.toThrow(/hold_limit_email/);
    // Changing only the email does not bypass the phone limit.
    await expect(
      createHold(db, { email: "other@example.com", phone: "+2348055555555", resourceId, serviceId: hairId, startsAt: monday }),
    ).rejects.toThrow(/hold_limit_phone/);
  });
});

describe("payment confirmation", () => {
  it("confirms a held booking and allocates the deposit exactly once", async () => {
    const t = at(9); t.setUTCDate(t.getUTCDate() + 7);
    const hold = await createHold(db, { email: "f@example.com", phone: "+2348066666666", resourceId, serviceId: hairId, startsAt: t });
    expect(Number(hold.deposit_due_kobo)).toBe(DEPOSIT);
    await insertPayment(db, hold.booking_id, "pay-1", DEPOSIT);
    expect(await confirmPayment(db, "pay-1", DEPOSIT)).toBe("confirmed");
    // Idempotent reprocessing (duplicate webhook).
    expect(await confirmPayment(db, "pay-1", DEPOSIT)).toBe("already_applied");
    const allocs = await db.query(`select * from payment_allocations where booking_id=$1`, [hold.booking_id]);
    expect(allocs.rows).toHaveLength(1);
  });

  it("duplicate successful payment is unapplied and queued for refund", async () => {
    const t = at(13); t.setUTCDate(t.getUTCDate() + 7);
    const hold = await createHold(db, { email: "g@example.com", phone: "+2348077777777", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, hold.booking_id, "pay-2a", DEPOSIT);
    await insertPayment(db, hold.booking_id, "pay-2b", DEPOSIT);
    expect(await confirmPayment(db, "pay-2a", DEPOSIT)).toBe("confirmed");
    expect(await confirmPayment(db, "pay-2b", DEPOSIT)).toBe("duplicate_unapplied");
    const allocs = await db.query(`select * from payment_allocations where booking_id=$1`, [hold.booking_id]);
    expect(allocs.rows).toHaveLength(1);
    const refunds = await db.query<{ reason: string }>(
      `select reason from refunds r join payments p on p.id=r.payment_id where p.reference='pay-2b'`);
    expect(refunds.rows[0].reason).toBe("duplicate_payment");
  });

  it("wrong amount never confirms", async () => {
    const t = at(16); t.setUTCDate(t.getUTCDate() + 7);
    const hold = await createHold(db, { email: "h@example.com", phone: "+2348088888888", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, hold.booking_id, "pay-3", DEPOSIT);
    expect(await confirmPayment(db, "pay-3", DEPOSIT - 100)).toBe("wrong_amount");
    const b = await db.query<{ status: string }>(`select status from bookings where id=$1`, [hold.booking_id]);
    expect(b.rows[0].status).toBe("held");
  });

  it("allocations are immutable", async () => {
    await expect(db.query(`update payment_allocations set amount_kobo = 1`)).rejects.toThrow(/immutable/);
    await expect(db.query(`delete from payment_allocations`)).rejects.toThrow(/immutable/);
  });
});

describe("late payment", () => {
  it("recovers the booking when the slot is still free", async () => {
    const t = at(9); t.setUTCDate(t.getUTCDate() + 14);
    const hold = await createHold(db, { email: "i@example.com", phone: "+2348010101010", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, hold.booking_id, "pay-4", DEPOSIT);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id=$1`, [hold.booking_id]);
    expect(await confirmPayment(db, "pay-4", DEPOSIT)).toBe("late_recovered");
  });

  it("slot taken -> recovery_pending, alternative selection is transactional, deadline refunds", async () => {
    const t = at(13); t.setUTCDate(t.getUTCDate() + 14);
    const late = await createHold(db, { email: "j@example.com", phone: "+2348012121212", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, late.booking_id, "pay-5", DEPOSIT);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id=$1`, [late.booking_id]);
    // Someone else takes the slot and confirms.
    const winner = await createHold(db, { email: "k@example.com", phone: "+2348013131313", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, winner.booking_id, "pay-6", DEPOSIT);
    expect(await confirmPayment(db, "pay-6", DEPOSIT)).toBe("confirmed");
    // Late payment arrives: not confirmed, recovery offered.
    expect(await confirmPayment(db, "pay-5", DEPOSIT)).toBe("recovery_pending");
    // Selecting the taken slot fails; selecting a free alternative succeeds atomically.
    const taken = await db.query<{ recover_late_payment: string }>(
      `select recover_late_payment($1,$2)`, [late.booking_id, t.toISOString()]);
    expect(taken.rows[0].recover_late_payment).toBe("slot_taken");
    const alt = new Date(t); alt.setUTCHours(16);
    const recovered = await db.query<{ recover_late_payment: string }>(
      `select recover_late_payment($1,$2)`, [late.booking_id, alt.toISOString()]);
    expect(recovered.rows[0].recover_late_payment).toBe("recovered");
    const allocs = await db.query(`select * from payment_allocations where booking_id=$1`, [late.booking_id]);
    expect(allocs.rows).toHaveLength(1);
  });

  it("recovery deadline expiry queues a refund", async () => {
    const t = at(9); t.setUTCDate(t.getUTCDate() + 21);
    const late = await createHold(db, { email: "l@example.com", phone: "+2348014141414", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, late.booking_id, "pay-7", DEPOSIT);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id=$1`, [late.booking_id]);
    const winner = await createHold(db, { email: "m@example.com", phone: "+2348015151515", resourceId, serviceId: hairId, startsAt: t });
    await insertPayment(db, winner.booking_id, "pay-8", DEPOSIT);
    await confirmPayment(db, "pay-8", DEPOSIT);
    expect(await confirmPayment(db, "pay-7", DEPOSIT)).toBe("recovery_pending");
    await db.query(`update bookings set recovery_deadline_at = now() - interval '1 minute' where id=$1`, [late.booking_id]);
    await db.query(`select expire_recoveries()`);
    const refunds = await db.query<{ reason: string }>(
      `select reason from refunds r join payments p on p.id=r.payment_id where p.reference='pay-7'`);
    expect(refunds.rows[0].reason).toBe("recovery_deadline");
  });
});

describe("webhook inbox claiming", () => {
  it("failed events are requeued, not discarded; expired lease cannot complete", async () => {
    await db.query(
      `insert into payment_events (event_type, event_key, reference, payload)
       values ('charge.success','charge.success:evt-1','evt-1','{}'::jsonb)`);
    const claim1 = await db.query<{ id: string; claim_token: string }>(
      `select id, claim_token from claim_payment_events('worker-a', 10, 120)`);
    expect(claim1.rows).toHaveLength(1);
    const { id, claim_token } = claim1.rows[0];
    // Processing fails -> failed with backoff, still claimable later.
    const failed = await db.query<{ fail_payment_event: boolean }>(
      `select fail_payment_event($1,$2,'boom')`, [id, claim_token]);
    expect(failed.rows[0].fail_payment_event).toBe(true);
    let row = await db.query<{ status: string }>(`select status from payment_events where id=$1`, [id]);
    expect(row.rows[0].status).toBe("failed");
    // Make it due and reclaim with another worker.
    await db.query(`update payment_events set next_retry_at = now() - interval '1 second' where id=$1`, [id]);
    const claim2 = await db.query<{ id: string; claim_token: string }>(
      `select id, claim_token from claim_payment_events('worker-b', 10, 120)`);
    expect(claim2.rows).toHaveLength(1);
    // Old claim token cannot complete.
    const stale = await db.query<{ complete_payment_event: boolean }>(
      `select complete_payment_event($1,$2)`, [id, claim_token]);
    expect(stale.rows[0].complete_payment_event).toBe(false);
    // Expired lease cannot complete either.
    await db.query(`update payment_events set lease_expires_at = now() - interval '1 second' where id=$1`, [id]);
    const expiredLease = await db.query<{ complete_payment_event: boolean }>(
      `select complete_payment_event($1,$2)`, [id, claim2.rows[0].claim_token]);
    expect(expiredLease.rows[0].complete_payment_event).toBe(false);
    // Reclaim after lease expiry and complete properly.
    const claim3 = await db.query<{ id: string; claim_token: string }>(
      `select id, claim_token from claim_payment_events('worker-c', 10, 120)`);
    const done = await db.query<{ complete_payment_event: boolean }>(
      `select complete_payment_event($1,$2)`, [id, claim3.rows[0].claim_token]);
    expect(done.rows[0].complete_payment_event).toBe(true);
    row = await db.query<{ status: string }>(`select status from payment_events where id=$1`, [id]);
    expect(row.rows[0].status).toBe("processed");
  });
});
