import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { ownVideos } from "./queries";

export type PeriodTotals = { views: number | null; watchMinutes: number | null; netSubscribers: number | null };
export type PlatformOverview = { platform: string; current: PeriodTotals; previous: PeriodTotals; usesEngagedViews: boolean };

function sum(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => x != null);
  return v.length ? v.reduce((s, x) => s + Number(x), 0) : null;
}

/**
 * Last 28 days vs the 28 before, per platform, for one brand. YouTube brand
 * channels use engaged views (former definition) when the API returns them.
 */
export async function brandOverview(brandId: string) {
  const admin = createAdminClient();
  const day = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
  const [{ data: accounts }, { data: daily }] = await Promise.all([
    admin.from("platform_accounts").select("id, platform, status").eq("brand_id", brandId).neq("status", "disconnected"),
    admin
      .from("account_daily_metrics")
      .select("platform_account_id, day, views, engaged_views, watch_time_minutes, subscribers_gained, subscribers_lost")
      .eq("brand_id", brandId)
      .gte("day", day(56)),
  ]);
  const platformOf = new Map((accounts ?? []).map((a) => [a.id, a.platform]));
  const cut = day(28);
  const platforms = [...new Set((accounts ?? []).map((a) => a.platform))];
  const perPlatform: PlatformOverview[] = platforms.map((platform) => {
    const rows = (daily ?? []).filter((r) => platformOf.get(r.platform_account_id) === platform);
    const engaged = platform === "youtube" && rows.some((r) => r.engaged_views != null);
    const totals = (list: typeof rows): PeriodTotals => ({
      views: sum(list.map((r) => (engaged ? r.engaged_views : r.views))),
      watchMinutes: sum(list.map((r) => (r.watch_time_minutes == null ? null : Number(r.watch_time_minutes)))),
      netSubscribers: platform === "youtube" ? sum(list.map((r) => (r.subscribers_gained == null ? null : (r.subscribers_gained ?? 0) - (r.subscribers_lost ?? 0)))) : null,
    });
    return { platform, current: totals(rows.filter((r) => r.day >= cut)), previous: totals(rows.filter((r) => r.day < cut)), usesEngagedViews: engaged };
  });
  const recent = await ownVideos(brandId, { sinceDays: 28, limit: 100 });
  const best = recent.filter((v) => v.score).sort((a, b) => b.score!.score - a.score!.score)[0] ?? null;
  return { perPlatform, best, accounts: accounts ?? [], expired: (accounts ?? []).filter((a) => a.status !== "active").length };
}

/** Relative change between two periods, null when not comparable. */
export function change(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null || prev === 0) return null;
  return (cur - prev) / prev;
}
