export type QuotaKey = "youtube" | "youtube_search" | "youtube_analytics" | "instagram" | "tiktok" | "gemini_video";

/** YouTube quotas reset at midnight Pacific time; others are counted per UTC day. */
export const QUOTA_TIMEZONES: Record<QuotaKey, string> = {
  youtube: "America/Los_Angeles",
  youtube_search: "America/Los_Angeles",
  youtube_analytics: "America/Los_Angeles",
  instagram: "UTC",
  tiktok: "UTC",
  gemini_video: "America/Los_Angeles",
};

export const QUOTA_LABELS: Record<QuotaKey, string> = {
  youtube: "YouTube Data API (unités)",
  youtube_search: "YouTube recherche (appels)",
  youtube_analytics: "YouTube Analytics (appels)",
  instagram: "Instagram Graph API (appels)",
  tiktok: "TikTok API (appels)",
  gemini_video: "Gemini (minutes de vidéo analysées)",
};

/** Calendar date (YYYY-MM-DD) of "today" in the quota's time zone. */
export function quotaDay(key: QuotaKey, now: Date = new Date()): string {
  return dateInZone(now, QUOTA_TIMEZONES[key]);
}

export function dateInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** First instant at which the quota day changes (searched minute by minute over 25 h). */
export function nextQuotaReset(key: QuotaKey, now: Date = new Date()): Date {
  const today = quotaDay(key, now);
  // coarse search by hour, then refine by minute
  let t = now.getTime();
  for (let h = 0; h < 26; h++) {
    t += 3_600_000;
    if (quotaDay(key, new Date(t)) !== today) {
      let lo = t - 3_600_000;
      let hi = t;
      while (hi - lo > 60_000) {
        const mid = Math.floor((lo + hi) / 2);
        if (quotaDay(key, new Date(mid)) !== today) hi = mid;
        else lo = mid;
      }
      return new Date(hi + 60_000);
    }
  }
  return new Date(now.getTime() + 86_400_000);
}
