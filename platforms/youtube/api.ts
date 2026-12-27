import "server-only";
import { hasEnv, requireEnv } from "@/core/config/env";
import { consumeQuota } from "@/core/quota";
import { PermanentJobError } from "@/core/jobs/types";
import { fetchJson } from "@/core/platforms/http";

const DATA_API = "https://www.googleapis.com/youtube/v3";
const ANALYTICS_API = "https://youtubeanalytics.googleapis.com/v2/reports";

/** Quota units per Data API operation (official cost table). */
export const YOUTUBE_COSTS: Record<string, number> = {
  "channels.list": 1,
  "playlistItems.list": 1,
  "videos.list": 1,
  "search.list": 100,
};

export type Auth = { accessToken?: string | null };

/**
 * Calls the Data API v3. Every call reserves its quota units in api_usage
 * first: the job stops (RetryLaterError) before the daily limit.
 */
export async function dataApi<T>(resource: string, params: Record<string, string>, auth: Auth = {}): Promise<T> {
  const op = `${resource}.list`;
  await consumeQuota("youtube", YOUTUBE_COSTS[op] ?? 1);
  if (op === "search.list") await consumeQuota("youtube_search", 1);
  const qs = new URLSearchParams(params);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (auth.accessToken) {
    headers.Authorization = `Bearer ${auth.accessToken}`;
  } else if (hasEnv("GOOGLE_API_KEY")) {
    qs.set("key", requireEnv("GOOGLE_API_KEY"));
  } else {
    throw new PermanentJobError("GOOGLE_API_KEY manquante : impossible de lire les données publiques YouTube.");
  }
  return fetchJson<T>(`${DATA_API}/${resource}?${qs}`, { headers, label: `YouTube ${op}` });
}

export type AnalyticsReport = {
  columnHeaders: { name: string; columnType: string; dataType: string }[];
  rows?: (string | number)[][];
};

/** YouTube Analytics API (own channel, OAuth). Counted under youtube_analytics. */
export async function analyticsApi(params: Record<string, string>, accessToken: string): Promise<AnalyticsReport> {
  await consumeQuota("youtube_analytics", 1);
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  return fetchJson<AnalyticsReport>(`${ANALYTICS_API}?${qs}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    label: "YouTube Analytics",
  });
}

/** Report rows as objects keyed by column name. */
export function reportRows(report: AnalyticsReport): Record<string, string | number>[] {
  const names = report.columnHeaders.map((h) => h.name);
  return (report.rows ?? []).map((row) => Object.fromEntries(names.map((n, i) => [n, row[i]!])));
}

export type YtChannel = {
  id: string;
  snippet?: { title?: string; customUrl?: string; thumbnails?: Record<string, { url: string }> };
  statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
};

export type YtVideo = {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    channelId?: string;
    channelTitle?: string;
    tags?: string[];
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url: string; width?: number; height?: number }>;
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  liveStreamingDetails?: Record<string, string>;
  fileDetails?: { videoStreams?: { widthPixels?: number; heightPixels?: number }[] };
};
