import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import type { OwnMetrics, RetentionData } from "@/core/platforms/types";
import { recordSnapshots } from "./ingest";

function metricRow(brandId: string, videoId: string, kind: "lifetime" | "d7" | "d30", m: OwnMetrics) {
  return {
    brand_id: brandId,
    video_id: videoId,
    kind,
    views: m.views ?? null,
    impressions: m.impressions ?? null,
    impressions_ctr: m.impressionsCtr ?? null,
    engaged_views: m.engagedViews ?? null,
    watch_time_minutes: m.watchTimeMinutes ?? null,
    avg_view_duration_s: m.avgViewDurationS ?? null,
    avg_view_pct: m.avgViewPct ?? null,
    reach: m.reach ?? null,
    avg_watch_time_s: m.avgWatchTimeS ?? null,
    total_watch_time_s: m.totalWatchTimeS ?? null,
    skip_rate: m.skipRate ?? null,
    full_watch_rate: m.fullWatchRate ?? null,
    likes: m.likes ?? null,
    comments: m.comments ?? null,
    shares: m.shares ?? null,
    saves: m.saves ?? null,
    reposts: m.reposts ?? null,
    subscribers_gained: m.subscribersGained ?? null,
    traffic_sources: m.trafficSources ? asJson(m.trafficSources) : null,
    fetched_at: new Date().toISOString(),
  };
}

/**
 * Saves own metrics (lifetime) and freezes D+7 / D+30 copies the first time
 * a video passes those ages. When engaged views are available, a snapshot is
 * recorded so the outlier score uses engaged views for brand channels.
 */
export async function saveOwnMetrics(
  brandId: string,
  videos: { id: string; externalId: string; publishedAt: string }[],
  metrics: Map<string, OwnMetrics>,
) {
  const admin = createAdminClient();
  const rows: ReturnType<typeof metricRow>[] = [];
  const now = Date.now();
  const ids = videos.map((v) => v.id);
  const { data: frozen } = await admin.from("own_video_metrics").select("video_id, kind").in("video_id", ids).neq("kind", "lifetime");
  const has = new Set((frozen ?? []).map((f) => `${f.video_id}:${f.kind}`));
  const engagedSnapshots: Parameters<typeof recordSnapshots>[0] = [];

  for (const v of videos) {
    const m = metrics.get(v.externalId);
    if (!m) continue;
    rows.push(metricRow(brandId, v.id, "lifetime", m));
    const ageDays = (now - new Date(v.publishedAt).getTime()) / 86_400_000;
    if (ageDays >= 7 && ageDays < 9 && !has.has(`${v.id}:d7`)) rows.push(metricRow(brandId, v.id, "d7", m));
    if (ageDays >= 30 && ageDays < 33 && !has.has(`${v.id}:d30`)) rows.push(metricRow(brandId, v.id, "d30", m));
    if (m.engagedViews != null && m.views != null) {
      engagedSnapshots.push({
        videoId: v.id,
        publishedAt: new Date(v.publishedAt),
        isOwn: true,
        stats: { views: m.views, engagedViews: m.engagedViews, likes: m.likes ?? null, comments: m.comments ?? null, shares: m.shares ?? null, saves: m.saves ?? null },
      });
    }
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from("own_video_metrics").upsert(rows.slice(i, i + 200), { onConflict: "video_id,kind" });
    if (error) throw new Error(`Enregistrement des métriques : ${error.message}`);
  }
  if (engagedSnapshots.length > 0) {
    // Only for videos whose snapshot is due, to keep the schedule.
    const { data: due } = await admin
      .from("videos")
      .select("id")
      .in("id", engagedSnapshots.map((s) => s.videoId))
      .or(`next_snapshot_at.is.null,next_snapshot_at.lte.${new Date().toISOString()}`);
    const dueIds = new Set((due ?? []).map((d) => d.id));
    await recordSnapshots(engagedSnapshots.filter((s) => dueIds.has(s.videoId)));
  }
}

export async function saveRetention(brandId: string, videoId: string, data: RetentionData) {
  const admin = createAdminClient();
  const { data: existing } = await admin.from("own_video_metrics").select("id").eq("video_id", videoId).eq("kind", "lifetime").maybeSingle();
  if (existing) {
    await admin
      .from("own_video_metrics")
      .update({ retention_curve: asJson(data.curve), relative_retention: data.relative ? asJson(data.relative) : null })
      .eq("id", existing.id);
  } else {
    await admin.from("own_video_metrics").insert({
      brand_id: brandId,
      video_id: videoId,
      kind: "lifetime",
      retention_curve: asJson(data.curve),
      relative_retention: data.relative ? asJson(data.relative) : null,
    });
  }
}

export async function saveDailyAccountMetrics(
  brandId: string,
  platformAccountId: string,
  rows: { day: string; views?: number | null; engagedViews?: number | null; watchTimeMinutes?: number | null; subscribersGained?: number | null; subscribersLost?: number | null; followers?: number | null; reach?: number | null }[],
) {
  if (rows.length === 0) return;
  const admin = createAdminClient();
  const { error } = await admin.from("account_daily_metrics").upsert(
    rows.map((r) => ({
      brand_id: brandId,
      platform_account_id: platformAccountId,
      day: r.day,
      views: r.views ?? null,
      engaged_views: r.engagedViews ?? null,
      watch_time_minutes: r.watchTimeMinutes ?? null,
      subscribers_gained: r.subscribersGained ?? null,
      subscribers_lost: r.subscribersLost ?? null,
      followers: r.followers ?? null,
      reach: r.reach ?? null,
      fetched_at: new Date().toISOString(),
    })),
    { onConflict: "platform_account_id,day" },
  );
  if (error) throw new Error(`Métriques quotidiennes : ${error.message}`);
}
