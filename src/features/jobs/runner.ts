import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Shared execution wrapper for externally scheduled job endpoints.
 *
 * cron-job.org is only the alarm clock. The endpoint still performs the real
 * Supabase work, claims a job_runs row for overlap protection/history, keeps
 * itself inside an internal time budget below the scheduler's 30s timeout,
 * and reports partial failures accurately.
 */
export const JOB_TIME_BUDGET_MS = 22_000;
export const JOB_LEASE_SECONDS = 45;

export interface JobOutcome {
  processed: number;
  failures: number;
  detail?: Record<string, unknown>;
  error?: string;
}

export interface JobRunResult extends JobOutcome {
  job: string;
  executionId: string | null;
  status: "succeeded" | "partial" | "failed" | "skipped";
  httpStatus: number;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

export function deadlineFromNow(budgetMs = JOB_TIME_BUDGET_MS): number {
  return Date.now() + budgetMs;
}

export function hasTime(deadlineMs: number, reserveMs = 750): boolean {
  return Date.now() + reserveMs < deadlineMs;
}

/**
 * Process items with bounded concurrency and a deadline. Items not started
 * before the deadline are left for the next scheduled invocation; claimed
 * webhook/notification rows recover through their existing leases/backoff.
 */
export async function processWithBudget<T, R>(
  items: T[],
  opts: {
    concurrency: number;
    deadlineMs: number;
    worker: (item: T) => Promise<R>;
  },
): Promise<{ results: R[]; started: number; deferred: number }> {
  const results: R[] = [];
  let index = 0;
  let started = 0;

  async function runWorker() {
    while (index < items.length) {
      if (!hasTime(opts.deadlineMs)) return;
      const item = items[index++];
      started++;
      results.push(await opts.worker(item));
    }
  }

  const workers = Array.from(
    { length: Math.max(1, Math.min(opts.concurrency, items.length || 1)) },
    () => runWorker(),
  );
  await Promise.all(workers);
  return { results, started, deferred: items.length - started };
}

function windowKey(date = new Date()): string {
  return date.toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm, descriptive only
}

export async function runScheduledJob(
  supabase: SupabaseClient,
  jobName: string,
  handler: (ctx: { executionId: string; deadlineMs: number }) => Promise<JobOutcome>,
  opts: { budgetMs?: number; leaseSeconds?: number } = {},
): Promise<JobRunResult> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const deadlineMs = started + (opts.budgetMs ?? JOB_TIME_BUDGET_MS);

  const { data: claimed, error: claimError } = await supabase.rpc("claim_job_run", {
    p_job_name: jobName,
    p_window_key: windowKey(new Date(started)),
    p_lease_seconds: opts.leaseSeconds ?? JOB_LEASE_SECONDS,
  });
  if (claimError) throw claimError;

  const run = Array.isArray(claimed) ? claimed[0] : claimed;
  if (!run?.id) {
    const finishedAt = new Date().toISOString();
    return {
      job: jobName,
      executionId: null,
      status: "skipped",
      httpStatus: 200,
      processed: 0,
      failures: 0,
      detail: { reason: "overlap" },
      startedAt,
      finishedAt,
      durationMs: Date.now() - started,
    };
  }

  let outcome: JobOutcome;
  try {
    outcome = await handler({ executionId: run.id, deadlineMs });
  } catch (err) {
    outcome = {
      processed: 0,
      failures: 1,
      error: err instanceof Error ? err.message : "job_failed",
    };
  }

  const status: JobRunResult["status"] =
    outcome.failures > 0
      ? outcome.processed > 0
        ? "partial"
        : "failed"
      : "succeeded";
  const detail = {
    ...(outcome.detail ?? {}),
    durationMs: Date.now() - started,
    budgetMs: opts.budgetMs ?? JOB_TIME_BUDGET_MS,
  };

  const { data: finished, error: finishError } = await supabase.rpc("finish_job_run", {
    p_id: run.id,
    p_status: status,
    p_processed_count: outcome.processed,
    p_failure_count: outcome.failures,
    p_detail: detail,
    p_error: outcome.error ?? null,
  });
  if (finishError) throw finishError;
  if (!finished) throw new Error("job_run_finish_failed");

  return {
    job: jobName,
    executionId: run.id,
    status,
    // 207 Multi-Status keeps partial failure visible without treating a
    // mostly-successful run as a scheduler failure. Total failure is 500 so
    // cron-job.org failure notifications/auto-disable behaviour can trigger.
    httpStatus: status === "failed" ? 500 : status === "partial" ? 207 : 200,
    processed: outcome.processed,
    failures: outcome.failures,
    detail,
    error: outcome.error,
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };
}
