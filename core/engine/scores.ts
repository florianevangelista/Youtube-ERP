import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { computeChannelScores, percentilesInClass, type ScoreAgePoint, type ScoringVideo, type SizeClass } from "@/core/analytics/outlier";
import { ageHours } from "@/core/analytics/snapshot-schedule";
import { chunk } from "@/core/platforms/http";

type Snap = { video_id: string; age_hours: number; views: number; engaged_views: number | null; likes: number | null; comments: number | null };

/**
 * Chooses the counted metric of a channel: engaged views for brand YouTube
 * channels when every video has them, likes for Instagram accounts seen only
 * through Business Discovery (no public views), views otherwise.
 */
export function chooseMetric(platform: string, isOwn: boolean, snaps: Snap[]): "views" | "engaged_views" | "likes" {
  if (platform === "youtube" && isOwn) {
    const byVideo = new Map<string, boolean>();
    for (const s of snaps) byVideo.set(s.video_id, (byVideo.get(s.video_id) ?? false) || s.engaged_views != null);
    if (byVideo.size > 0 && [...byVideo.values()].every(Boolean)) return "engaged_views";
  }
  if (platform === "instagram" && snaps.length > 0 && snaps.every((s) => !s.views) && snaps.some((s) => (s.likes ?? 0) > 0)) {
    return "likes";
  }
  return "views";
}

/** Recomputes baselines and outlier scores of one channel. */
export async function computeScoresForChannel(channelId: string): Promise<{ videos: number; scores: number; metric: string }> {
  const admin = createAdminClient();
  const { data: channel } = await admin.from("source_channels").select("id, platform, size_class").eq("id", channelId).maybeSingle();
  if (!channel) return { videos: 0, scores: 0, metric: "none" };
  const { data: videos } = await admin
    .from("videos")
    .select("id, platform, format, view_era, published_at, source_type")
    .eq("channel_id", channelId)
    .order("published_at", { ascending: false })
    .limit(400);
  const list = videos ?? [];
  if (list.length === 0) return { videos: 0, scores: 0, metric: "none" };

  const snaps: Snap[] = [];
  for (const part of chunk(list.map((v) => v.id), 100)) {
    const { data } = await admin
      .from("video_snapshots")
      .select("video_id, age_hours, views, engaged_views, likes, comments")
      .in("video_id", part)
      .order("captured_at");
    snaps.push(...((data ?? []) as Snap[]));
  }
  const isOwn = list.some((v) => v.source_type === "own");
  const metric = chooseMetric(channel.platform, isOwn, snaps);
  const valueOf = (s: Snap) => (metric === "engaged_views" ? (s.engaged_views ?? s.views) : metric === "likes" ? (s.likes ?? 0) : s.views);

  const byVideo = new Map<string, Snap[]>();
  for (const s of snaps) byVideo.set(s.video_id, [...(byVideo.get(s.video_id) ?? []), s]);
  const now = new Date();
  const scoring: ScoringVideo[] = list
    .filter((v) => byVideo.has(v.id))
    .map((v) => {
      const vs = byVideo.get(v.id)!;
      const last = vs[vs.length - 1]!;
      return {
        id: v.id,
        channelId,
        platform: v.platform,
        format: v.format,
        viewEra: v.view_era,
        publishedAt: new Date(v.published_at),
        snapshots: vs.map((s) => ({ ageHours: Number(s.age_hours), views: valueOf(s) })),
        currentViews: valueOf(last),
        currentAgeHours: ageHours(new Date(v.published_at), now),
        likes: last.likes,
        comments: last.comments,
      };
    });

  const { scores, baselines } = computeChannelScores(scoring);

  // Baselines: replace the channel's rows (unique index on an expression).
  await admin.from("baselines").delete().eq("channel_id", channelId);
  const baselineIds = new Map<string, string>();
  if (baselines.length > 0) {
    const { data: inserted, error } = await admin
      .from("baselines")
      .insert(
        baselines.map((b) => ({
          channel_id: b.channelId,
          platform: b.platform,
          format: b.format,
          view_era: b.viewEra,
          age_point: b.agePoint,
          metric: b.metric === "views" ? metric : b.metric,
          median_views: b.median,
          p90_views: b.p90,
          n_videos: b.n,
        })),
      )
      .select("id, format, view_era, age_point, metric");
    if (error) throw new Error(`Enregistrement des bases : ${error.message}`);
    for (const b of inserted ?? []) baselineIds.set(`${b.format}|${b.view_era ?? ""}|${b.age_point}|${b.metric}`, b.id);
  }

  // Percentile within the size class, against the whole catalog.
  const size = (channel.size_class as SizeClass | null) ?? null;
  const population: { videoId: string; agePoint: ScoreAgePoint; score: number; sizeClass: SizeClass | null }[] = [];
  for (const ap of new Set(scores.map((s) => s.agePoint))) {
    let q = admin.from("outlier_scores").select("video_id, score").eq("age_point", ap).limit(5000);
    q = size ? q.eq("size_class", size) : q.is("size_class", null);
    const { data } = await q;
    const mine = new Set(scores.map((s) => s.videoId));
    for (const r of data ?? []) if (!mine.has(r.video_id)) population.push({ videoId: r.video_id, agePoint: ap, score: r.score, sizeClass: size });
  }
  const all = [...population, ...scores.map((s) => ({ videoId: s.videoId, agePoint: s.agePoint, score: s.score, sizeClass: size }))];
  const pct = percentilesInClass(all);
  const formatOf = new Map(list.map((v) => [v.id, { format: v.format, era: v.view_era ?? "" }]));

  const rows = scores.map((s) => {
    const f = formatOf.get(s.videoId)!;
    return {
      video_id: s.videoId,
      age_point: s.agePoint,
      score: s.score,
      size_class: size,
      percentile_in_class: pct.get(`${s.videoId}|${s.agePoint}`) ?? null,
      baseline_id: baselineIds.get(`${f.format}|${f.era}|${s.agePoint}|${metric}`) ?? null,
      confidence: s.confidence,
      velocity_score: s.velocityScore,
      engagement_score: s.engagementScore,
      views_at_age: s.viewsAtAge,
      computed_at: now.toISOString(),
    };
  });
  for (const part of chunk(rows, 200)) {
    const { error } = await admin.from("outlier_scores").upsert(part, { onConflict: "video_id,age_point" });
    if (error) throw new Error(`Enregistrement des scores : ${error.message}`);
  }
  return { videos: scoring.length, scores: rows.length, metric };
}

export type VideoScore = { score: number; agePoint: string; confidence: string; percentile: number | null; velocity: number | null };

const ORDER = ["d7", "d30", "d3", "d1", "current_band"];

/** Primary score of each video (d7 > d30 > d3 > d1 > current band). */
export async function primaryScores(videoIds: string[]): Promise<Map<string, VideoScore>> {
  const admin = createAdminClient();
  const out = new Map<string, VideoScore>();
  for (const part of chunk(videoIds, 200)) {
    const { data } = await admin
      .from("outlier_scores")
      .select("video_id, age_point, score, confidence, percentile_in_class, velocity_score")
      .in("video_id", part);
    const grouped = new Map<string, NonNullable<typeof data>>();
    for (const r of data ?? []) grouped.set(r.video_id, [...(grouped.get(r.video_id) ?? []), r]);
    for (const [id, rows] of grouped) {
      const best = [...rows].sort((a, b) => ORDER.indexOf(a.age_point) - ORDER.indexOf(b.age_point))[0]!;
      const velocity = rows.find((r) => r.velocity_score != null)?.velocity_score ?? null;
      out.set(id, { score: best.score, agePoint: best.age_point, confidence: best.confidence, percentile: best.percentile_in_class, velocity });
    }
  }
  return out;
}
