import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { intEnv } from "@/core/config/env";
import { RetryLaterError } from "@/core/jobs/types";
import { nextQuotaReset, quotaDay, QUOTA_TIMEZONES, type QuotaKey } from "./time";

export { type QuotaKey } from "./time";

/** Daily limits. Jobs stop before the limit (YouTube keeps a safety margin). */
export function quotaLimit(key: QuotaKey): number {
  switch (key) {
    case "youtube": {
      const daily = intEnv("YOUTUBE_DAILY_QUOTA", 10_000);
      const margin = intEnv("YOUTUBE_QUOTA_SAFETY_MARGIN", 500);
      return Math.max(0, daily - margin);
    }
    case "youtube_search":
      return intEnv("YOUTUBE_SEARCH_DAILY_LIMIT", 100);
    case "youtube_analytics":
      return 100_000;
    case "instagram":
      return intEnv("INSTAGRAM_DAILY_CALL_LIMIT", 4_000);
    case "tiktok":
      return 20_000;
    case "gemini_video":
      // Free tier: 8 hours of YouTube video per day (kept 20 minutes below).
      return intEnv("GEMINI_DAILY_VIDEO_MINUTES", 460);
  }
}

export class QuotaExceededError extends RetryLaterError {
  constructor(public readonly key: QuotaKey) {
    super(`Quota journalier atteint pour ${key} : reprise après la remise à zéro.`, nextQuotaReset(key));
    this.name = "QuotaExceededError";
  }
}

/**
 * Reserves units before an API call. Throws QuotaExceededError (a
 * RetryLaterError: jobs are postponed to the next reset) when the call would
 * exceed the daily limit.
 */
export async function consumeQuota(key: QuotaKey, units: number): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("consume_api_quota", {
    p_key: key,
    p_units: units,
    p_limit: quotaLimit(key),
    p_tz: QUOTA_TIMEZONES[key],
  });
  if (error) throw new Error(`Compteur de quota indisponible : ${error.message}`);
  if (data !== true) throw new QuotaExceededError(key);
}

export type QuotaUsage = { key: QuotaKey; day: string; units: number; calls: number; limit: number; ratio: number };

export async function getQuotaUsageToday(): Promise<QuotaUsage[]> {
  const admin = createAdminClient();
  const keys = Object.keys(QUOTA_TIMEZONES) as QuotaKey[];
  const out: QuotaUsage[] = [];
  for (const key of keys) {
    const day = quotaDay(key);
    const { data } = await admin.from("api_usage").select("units, calls").eq("key", key).eq("day", day).maybeSingle();
    const limit = quotaLimit(key);
    const units = data?.units ?? 0;
    out.push({ key, day, units, calls: data?.calls ?? 0, limit, ratio: limit > 0 ? units / limit : 0 });
  }
  return out;
}

export async function getQuotaHistory(days = 14) {
  const admin = createAdminClient();
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data } = await admin.from("api_usage").select("*").gte("day", since).order("day");
  return data ?? [];
}
