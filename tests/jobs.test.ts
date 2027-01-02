import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { requireCronSecret } from "@/lib/rate-limit";
import { processWithBudget, runScheduledJob } from "@/features/jobs/runner";
import { reconcilePendingPayments } from "@/features/payments/reconcile";
import { sendNotification } from "@/features/notifications/sender";
import { createTestDb } from "./helpers/db";

const root = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.CRON_SECRET;
  delete process.env.RESEND_API_KEY;
  delete process.env.PAYSTACK_SECRET_KEY;
});

describe("cron authentication", () => {
  it("accepts only the exact bearer secret", () => {
    process.env.CRON_SECRET = "test-secret";
    expect(
      requireCronSecret(
        new Request("https://example.com/api/jobs/expire-holds", {
          headers: { authorization: "Bearer test-secret" },
        }),
      ),
    ).toBe(true);
    expect(
      requireCronSecret(
        new Request("https://example.com/api/jobs/expire-holds", {
          headers: { authorization: "Bearer wrong" },
        }),
      ),
    ).toBe(false);
    expect(requireCronSecret(new Request("https://example.com/api/jobs/expire-holds"))).toBe(false);
  });

  it("fails closed when CRON_SECRET is unset", () => {
    expect(
      requireCronSecret(
        new Request("https://example.com/api/jobs/expire-holds", {
          headers: { authorization: "Bearer anything" },
        }),
      ),
    ).toBe(false);
  });
});

function fakeSupabaseForRunner(claimRows: any[]) {
  const calls: any[] = [];
  return {
    calls,
    rpc: vi.fn(async (name: string, args: any) => {
      calls.push({ name, args });
      if (name === "claim_job_run") return { data: claimRows, error: null };
      if (name === "finish_job_run") return { data: true, error: null };
      return { data: null, error: null };
    }),
  } as any;
}

describe("scheduled job runner", () => {
  it("records execution history and returns 207 for partial failure", async () => {
    const supabase = fakeSupabaseForRunner([{ id: "run-1" }]);
    const result = await runScheduledJob(supabase, "reconcile-payments", async () => ({
      processed: 3,
      failures: 1,
      detail: { checked: 4 },
      error: "one_failed",
    }));

    expect(result.httpStatus).toBe(207);
    expect(result.status).toBe("partial");
    expect(result.executionId).toBe("run-1");
    expect(supabase.calls).toContainEqual(
      expect.objectContaining({
        name: "finish_job_run",
        args: expect.objectContaining({
          p_id: "run-1",
          p_status: "partial",
          p_processed_count: 3,
          p_failure_count: 1,
        }),
      }),
    );
  });

  it("returns 500 for total failure and still records the run", async () => {
    const supabase = fakeSupabaseForRunner([{ id: "run-2" }]);
    const result = await runScheduledJob(supabase, "expire-holds", async () => {
      throw new Error("db_down");
    });
    expect(result.httpStatus).toBe(500);
    expect(result.status).toBe("failed");
    expect(supabase.calls.at(-1).args).toMatchObject({
      p_status: "failed",
      p_failure_count: 1,
      p_error: "db_down",
    });
  });

  it("skips overlapping execution without running the handler", async () => {
    const supabase = fakeSupabaseForRunner([]);
    const handler = vi.fn(async () => ({ processed: 1, failures: 0 }));
    const result = await runScheduledJob(supabase, "send-notifications", handler);
    expect(result.status).toBe("skipped");
    expect(result.httpStatus).toBe(200);
    expect(result.detail).toEqual({ reason: "overlap" });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("timeout-safe batch processing", () => {
  it("defers unstarted work when the deadline has passed", async () => {
    const worker = vi.fn(async (n: number) => n);
    const result = await processWithBudget([1, 2, 3], {
      concurrency: 2,
      deadlineMs: Date.now() - 1,
      worker,
    });
    expect(result).toEqual({ results: [], started: 0, deferred: 3 });
    expect(worker).not.toHaveBeenCalled();
  });

  it("uses bounded concurrency", async () => {
    let active = 0;
    let maxActive = 0;
    const result = await processWithBudget([1, 2, 3, 4, 5], {
      concurrency: 2,
      deadlineMs: Date.now() + 5_000,
      worker: async (n) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
        return n;
      },
    });
    expect(result.results.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(maxActive).toBeLessThanOrEqual(2);
  });
});

describe("payment reconciliation partial failure", () => {
  it("continues after one payment fails", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const reference = decodeURIComponent(url.split("/").at(-1)!);
        return {
          ok: true,
          json: async () => ({
            data: { reference, amount: 1000, currency: "NGN", status: "success", channel: "card", id: 1 },
          }),
        };
      }),
    );

    const payments = [
      { id: "p1", reference: "REF-FAIL", status: "pending", created_at: new Date(Date.now() - 10 * 60_000).toISOString() },
      { id: "p2", reference: "REF-OK", status: "pending", created_at: new Date(Date.now() - 10 * 60_000).toISOString() },
    ];
    const supabase = {
      from: () => ({
        select: () => ({
          in: () => ({
            lt: () => ({
              order: () => ({
                limit: async () => ({ data: payments, error: null }),
              }),
            }),
          }),
        }),
      }),
      rpc: vi.fn(async (_name: string, args: any) =>
        args.p_reference === "REF-FAIL"
          ? { data: null, error: new Error("rpc_failed") }
          : { data: "confirmed", error: null },
      ),
    } as any;

    const result = await reconcilePendingPayments(supabase, { concurrency: 1 });
    expect(result.processed).toBe(1);
    expect(result.failures).toBe(1);
    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ reference: "REF-FAIL", outcome: "failed_will_retry" }),
        expect.objectContaining({ reference: "REF-OK", outcome: "confirmed" }),
      ]),
    );
  });
});

describe("Resend idempotency", () => {
  it("sends a stable Idempotency-Key header", async () => {
    process.env.RESEND_API_KEY = "re_test";
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "email-1" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await sendNotification({
      recipient: "customer@example.com",
      subject: "Confirmed",
      body: "Hello",
      idempotencyKey: "notification/booking-confirmed:TBS-1",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        headers: expect.objectContaining({
          "Idempotency-Key": "notification/booking-confirmed:TBS-1",
        }),
      }),
    );
  });
});

describe("job_runs migration overlap and recovery", () => {
  it("claims one run, blocks overlap, allows independent jobs, recovers stale runs", async () => {
    const db = await createTestDb();
    await db.exec(readFileSync(path.join(root, "supabase/migrations/0006_job_runs_scheduler.sql"), "utf8"));

    const first = await db.query<{ id: string }>(
      "select id from claim_job_run('expire-holds','2027-01-02T10:00',45)",
    );
    expect(first.rows).toHaveLength(1);

    const overlap = await db.query(
      "select id from claim_job_run('expire-holds','2027-01-02T10:00',45)",
    );
    expect(overlap.rows).toHaveLength(0);

    const independent = await db.query<{ id: string }>(
      "select id from claim_job_run('send-notifications','2027-01-02T10:00',45)",
    );
    expect(independent.rows).toHaveLength(1);

    await db.query(
      "update job_runs set lease_expires_at = now() - interval '1 second' where id = $1",
      [first.rows[0].id],
    );
    const recovered = await db.query<{ id: string }>(
      "select id from claim_job_run('expire-holds','2027-01-02T10:01',45)",
    );
    expect(recovered.rows).toHaveLength(1);

    const stale = await db.query<{ status: string; error: string }>(
      "select status, error from job_runs where id = $1",
      [first.rows[0].id],
    );
    expect(stale.rows[0]).toMatchObject({ status: "failed", error: "lease_expired" });

    const finished = await db.query<{ finish_job_run: boolean }>(
      "select finish_job_run($1,'partial',3,1,'{\"checked\":4}'::jsonb,'one_failed')",
      [recovered.rows[0].id],
    );
    expect(finished.rows[0].finish_job_run).toBe(true);
  });
});
