import type { AdminClient } from "@/core/db/admin";
import type { Json, Tables } from "@/core/db/helpers";

export type JobRow = Tables<"jobs">;

export type EnqueueOptions = {
  brandId?: string | null;
  dedupeKey?: string;
  runAfter?: Date;
  maxAttempts?: number;
};

export type JobContext = {
  job: JobRow;
  admin: AdminClient;
  /** Epoch ms after which the handler should stop and reschedule itself. */
  deadline: number;
  enqueue: (type: string, payload?: Record<string, unknown>, options?: EnqueueOptions) => Promise<void>;
};

export type JobOutcome =
  | void
  | { result?: Json }
  /** Work is not finished: queue the same job again (keeps attempts untouched). */
  | { continueAfterSeconds: number; payload?: Record<string, unknown>; result?: Json };

export type JobHandler = (payload: Record<string, unknown>, ctx: JobContext) => Promise<JobOutcome>;

/** Throw to postpone a job without counting a failed attempt (quota exhausted, token pending...). */
export class RetryLaterError extends Error {
  constructor(
    message: string,
    public readonly retryAt: Date,
  ) {
    super(message);
    this.name = "RetryLaterError";
  }
}

/** Throw when retrying cannot help (missing configuration, deleted entity...). */
export class PermanentJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentJobError";
  }
}
