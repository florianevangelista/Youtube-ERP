import "server-only";
import { createAdminClient, type AdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { retryDelaySeconds } from "./backoff";
import { RetryLaterError, PermanentJobError, type EnqueueOptions, type JobRow } from "./types";
import { resolveJobHandler } from "./registry";

export async function enqueueJob(
  type: string,
  payload: Record<string, unknown> = {},
  options: EnqueueOptions = {},
  admin: AdminClient = createAdminClient(),
): Promise<void> {
  const row = {
    type,
    payload: asJson(payload),
    brand_id: options.brandId ?? null,
    dedupe_key: options.dedupeKey ?? null,
    run_after: (options.runAfter ?? new Date()).toISOString(),
    max_attempts: options.maxAttempts ?? 5,
  };
  if (options.dedupeKey) {
    // An identical job already pending/running is enough: skip silently.
    const { data: existing } = await admin
      .from("jobs")
      .select("id")
      .eq("dedupe_key", options.dedupeKey)
      .in("status", ["pending", "running"])
      .maybeSingle();
    if (existing) return;
  }
  const { error } = await admin.from("jobs").insert(row);
  if (error && !error.message.includes("jobs_dedupe_active_idx")) {
    throw new Error(`Impossible de créer la tâche ${type} : ${error.message}`);
  }
}

async function markDone(admin: AdminClient, job: JobRow, result: unknown) {
  await admin
    .from("jobs")
    .update({ status: "done", finished_at: new Date().toISOString(), locked_at: null, last_error: null, result: asJson(result ?? null) })
    .eq("id", job.id);
}

async function markFailed(admin: AdminClient, job: JobRow, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const permanent = error instanceof PermanentJobError;
  if (error instanceof RetryLaterError) {
    await admin
      .from("jobs")
      .update({
        status: "pending",
        locked_at: null,
        run_after: error.retryAt.toISOString(),
        last_error: message,
        // a postponement is not a failed attempt
        attempts: Math.max(0, job.attempts - 1),
      })
      .eq("id", job.id);
    return;
  }
  if (permanent || job.attempts >= job.max_attempts) {
    await admin
      .from("jobs")
      .update({ status: "failed", locked_at: null, last_error: message, finished_at: new Date().toISOString() })
      .eq("id", job.id);
    await admin.from("alerts").upsert(
      {
        brand_id: job.brand_id,
        kind: "job_failed",
        title: `Tâche en échec : ${job.type}`,
        body: message.slice(0, 500),
        payload: asJson({ jobId: job.id, type: job.type }),
        dedupe_key: `job_failed:${job.type}:${job.brand_id ?? "global"}`,
        resolved_at: null,
      },
      { onConflict: "dedupe_key" },
    );
    return;
  }
  const retryAt = new Date(Date.now() + retryDelaySeconds(job.attempts) * 1000);
  await admin
    .from("jobs")
    .update({ status: "pending", locked_at: null, run_after: retryAt.toISOString(), last_error: message })
    .eq("id", job.id);
}

export async function runJob(job: JobRow, deadline: number, admin: AdminClient = createAdminClient()) {
  try {
    const handler = await resolveJobHandler(job.type);
    if (!handler) throw new PermanentJobError(`Type de tâche inconnu : ${job.type}`);
    const outcome = await handler((job.payload ?? {}) as Record<string, unknown>, {
      job,
      admin,
      deadline,
      enqueue: (type, payload, options) =>
        enqueueJob(type, payload, { brandId: job.brand_id, ...options }, admin),
    });
    if (outcome && "continueAfterSeconds" in outcome) {
      await admin
        .from("jobs")
        .update({
          status: "pending",
          locked_at: null,
          attempts: Math.max(0, job.attempts - 1),
          run_after: new Date(Date.now() + outcome.continueAfterSeconds * 1000).toISOString(),
          payload: asJson(outcome.payload ?? job.payload),
          result: asJson(outcome.result ?? null),
        })
        .eq("id", job.id);
      return { id: job.id, type: job.type, status: "continued" as const };
    }
    await markDone(admin, job, outcome && "result" in outcome ? outcome.result : null);
    return { id: job.id, type: job.type, status: "done" as const };
  } catch (error) {
    await markFailed(admin, job, error);
    return {
      id: job.id,
      type: job.type,
      status: "error" as const,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Processes ready jobs until the time budget is spent. Called by the worker
 * route (pg_cron every minute) and by the "run now" button.
 */
export async function runWorker(budgetMs = 50_000, batchSize = 5) {
  const admin = createAdminClient();
  const started = Date.now();
  const deadline = started + budgetMs;
  const results: Awaited<ReturnType<typeof runJob>>[] = [];
  while (Date.now() < deadline - 5_000) {
    const { data: jobs, error } = await admin.rpc("claim_jobs", { p_limit: batchSize });
    if (error) throw new Error(`claim_jobs : ${error.message}`);
    if (!jobs || jobs.length === 0) break;
    for (const job of jobs) {
      if (Date.now() >= deadline - 3_000) {
        // Out of time: release the claimed job untouched.
        await admin
          .from("jobs")
          .update({ status: "pending", locked_at: null, attempts: Math.max(0, job.attempts - 1) })
          .eq("id", job.id);
        continue;
      }
      results.push(await runJob(job, deadline, admin));
    }
  }
  return { processed: results.length, durationMs: Date.now() - started, results };
}

export async function retryJob(jobId: string) {
  const admin = createAdminClient();
  await admin
    .from("jobs")
    .update({ status: "pending", attempts: 0, run_after: new Date().toISOString(), last_error: null, finished_at: null })
    .eq("id", jobId);
}

export async function cancelJob(jobId: string) {
  const admin = createAdminClient();
  await admin.from("jobs").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", jobId);
}
