import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { parseVector } from "@/core/db/helpers";
import { chunk } from "@/core/platforms/http";
import type { FeatureSheet } from "@/core/analytics/traits";
import { latestFeatures } from "./lift";
import { primaryScores, type VideoScore } from "./scores";

/**
 * Read services of the analysis engine, used by the modules (they never read
 * the catalog tables themselves). The caller has checked brand access.
 */
export type CatalogVideo = {
  id: string;
  channelId: string;
  channelName: string | null;
  platform: string;
  format: string;
  title: string;
  publishedAt: string;
  thumbnailUrl: string | null;
  permalink: string | null;
  durationS: number | null;
  viewEra: string | null;
  sourceType: string;
  score: VideoScore | null;
  features?: FeatureSheet | null;
};

type Row = {
  id: string;
  channel_id: string;
  platform: string;
  format: string;
  title: string;
  published_at: string;
  thumbnail_url: string | null;
  permalink: string | null;
  duration_s: number | null;
  view_era: string | null;
  source_type: string;
  source_channels: { display_name: string | null; handle: string | null } | null;
};

const SELECT = "id, channel_id, platform, format, title, published_at, thumbnail_url, permalink, duration_s, view_era, source_type, source_channels(display_name, handle)";

async function hydrate(rows: Row[], withFeatures: boolean): Promise<CatalogVideo[]> {
  const ids = rows.map((r) => r.id);
  const [scores, features] = await Promise.all([primaryScores(ids), withFeatures ? latestFeatures(ids) : Promise.resolve(new Map<string, FeatureSheet>())]);
  return rows.map((r) => ({
    id: r.id,
    channelId: r.channel_id,
    channelName: r.source_channels?.display_name ?? r.source_channels?.handle ?? null,
    platform: r.platform,
    format: r.format,
    title: r.title,
    publishedAt: r.published_at,
    thumbnailUrl: r.thumbnail_url,
    permalink: r.permalink,
    durationS: r.duration_s,
    viewEra: r.view_era,
    sourceType: r.source_type,
    score: scores.get(r.id) ?? null,
    features: withFeatures ? (features.get(r.id) ?? null) : undefined,
  }));
}

export async function trackedChannelIds(brandId: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("tracked_sources").select("channel_id").eq("brand_id", brandId).eq("active", true);
  return (data ?? []).map((t) => t.channel_id);
}

/**
 * Niche videos of the brand's tracked channels, sorted by score. YouTube
 * videos before 24 Aug 2026 are excluded unless includePreEra is set (then
 * shown separately, never mixed in a comparison).
 */
export async function nicheVideos(
  brandId: string,
  opts: { platform?: string | null; format?: string | null; sinceDays?: number; minScore?: number; limit?: number; withFeatures?: boolean; includePreEra?: boolean } = {},
): Promise<CatalogVideo[]> {
  const admin = createAdminClient();
  const channelIds = await trackedChannelIds(brandId);
  if (channelIds.length === 0) return [];
  const since = new Date(Date.now() - (opts.sinceDays ?? 90) * 86_400_000).toISOString();
  const rows: Row[] = [];
  for (const part of chunk(channelIds, 100)) {
    let q = admin.from("videos").select(SELECT).in("channel_id", part).gte("published_at", since).limit(3000);
    if (opts.platform) q = q.eq("platform", opts.platform);
    if (opts.format) q = q.eq("format", opts.format);
    const { data } = await q;
    rows.push(...((data ?? []) as unknown as Row[]));
  }
  const eligible = rows.filter((r) => opts.includePreEra || r.platform !== "youtube" || r.view_era === "post_2026_08_24");
  const scores = await primaryScores(eligible.map((r) => r.id));
  const sorted = eligible
    .filter((r) => (scores.get(r.id)?.score ?? 0) >= (opts.minScore ?? 0))
    .sort((a, b) => (scores.get(b.id)?.score ?? 0) - (scores.get(a.id)?.score ?? 0))
    .slice(0, opts.limit ?? 50);
  return hydrate(sorted, opts.withFeatures ?? false);
}

/** The brand's own videos (connected accounts only), newest first. */
export async function ownVideos(brandId: string, opts: { platform?: string | null; limit?: number; sinceDays?: number } = {}): Promise<CatalogVideo[]> {
  const admin = createAdminClient();
  const { data: accounts } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).neq("status", "disconnected");
  const ids = (accounts ?? []).map((a) => a.id);
  if (ids.length === 0) return [];
  let q = admin.from("videos").select(SELECT).in("platform_account_id", ids).order("published_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.platform) q = q.eq("platform", opts.platform);
  if (opts.sinceDays) q = q.gte("published_at", new Date(Date.now() - opts.sinceDays * 86_400_000).toISOString());
  const { data } = await q;
  return hydrate((data ?? []) as unknown as Row[], false);
}

/** One video readable by the brand (own or tracked), with features and snapshots. */
export async function videoDetail(brandId: string, videoId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(videoId)) return null;
  const admin = createAdminClient();
  const { data: row } = await admin.from("videos").select(SELECT).eq("id", videoId).maybeSingle();
  if (!row) return null;
  const r = row as unknown as Row;
  const [tracked, own] = await Promise.all([
    admin.from("tracked_sources").select("id").eq("brand_id", brandId).eq("channel_id", r.channel_id).maybeSingle(),
    admin.from("platform_accounts").select("id").eq("brand_id", brandId).eq("channel_id", r.channel_id).maybeSingle(),
  ]);
  if (!tracked.data && !own.data) return null; // not visible for this brand
  const [video] = await hydrate([r], true);
  const [{ data: snaps }, { data: scores }, { data: metrics }] = await Promise.all([
    admin.from("video_snapshots").select("captured_at, age_hours, views, engaged_views, likes, comments").eq("video_id", videoId).order("captured_at"),
    admin.from("outlier_scores").select("age_point, score, confidence, percentile_in_class, velocity_score, engagement_score, views_at_age").eq("video_id", videoId),
    own.data ? admin.from("own_video_metrics").select("*").eq("video_id", videoId).eq("brand_id", brandId) : Promise.resolve({ data: [] as never[] }),
  ]);
  return { video: video!, isOwn: Boolean(own.data), snapshots: snaps ?? [], scores: scores ?? [], metrics: metrics ?? [] };
}

/** Scored niche titles with their embeddings (title scoring corpus, era B only). */
export async function titleCorpus(brandId: string, format: string | null) {
  const videos = await nicheVideos(brandId, { format, sinceDays: 730, limit: 5000 });
  const admin = createAdminClient();
  const vectors = new Map<string, number[]>();
  for (const part of chunk(videos.map((v) => v.id), 200)) {
    const { data } = await admin.from("embeddings").select("entity_id, vector").eq("entity_type", "video").eq("kind", "title").in("entity_id", part);
    for (const r of data ?? []) {
      const v = parseVector(r.vector);
      if (v) vectors.set(r.entity_id, v);
    }
  }
  return videos
    .filter((v) => v.score && vectors.has(v.id))
    .map((v) => ({ id: v.id, channelId: v.channelId, vector: vectors.get(v.id)!, score: v.score!.score, title: v.title }));
}

/** Alerts of a brand (open first). */
export async function brandAlerts(brandId: string, limit = 20) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("alerts")
    .select("id, kind, title, body, payload, created_at, resolved_at")
    .eq("brand_id", brandId)
    .is("resolved_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}

/** Niche trait table of a scope (lift strong vs weak within channels), from the weekly computation. */
export async function nicheTraitTable(brandId: string, scope: "title" | "thumbnail" | "hook" | "topic") {
  const { data } = await createAdminClient()
    .from("learned_rules")
    .select("id, trait_key, statement, platform, format, niche_effect, niche_n, niche_channels, ci_low, ci_high, confidence, status, own_effect, own_n, blended_effect, updated_at")
    .eq("brand_id", brandId)
    .eq("scope", scope)
    .not("niche_effect", "is", null)
    .order("niche_effect", { ascending: false });
  return data ?? [];
}
