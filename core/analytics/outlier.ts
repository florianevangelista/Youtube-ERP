import { AGE_POINTS, AGE_POINT_HOURS, interpolateAt, isReliableInterpolation, type AgePoint, type SnapshotPoint } from "./age-points";
import { median, percentileRank, quantile } from "./stats";

/**
 * Outperformance score: how many times a video beats the norm of its own
 * channel at equal age.  S(v, a) = views_v(a) / median{ views_u(a) : u in B_v }
 * B_v = the 10 to 20 latest videos of the same channel, same format, same view
 * era, excluding v. Fewer than 5 videos in B_v → low confidence.
 */

export type SizeClass = "micro" | "small" | "mid" | "large";
export type Confidence = "high" | "low" | "approx";
export type ScoreAgePoint = AgePoint | "current_band";

export const PRE_ERA = "pre_2026_08_24";
export const POST_ERA = "post_2026_08_24";

export function sizeClass(followers: number | null | undefined): SizeClass | null {
  if (followers == null || !Number.isFinite(followers)) return null;
  if (followers < 10_000) return "micro";
  if (followers < 100_000) return "small";
  if (followers < 1_000_000) return "mid";
  return "large";
}

export type ScoringVideo = {
  id: string;
  channelId: string;
  platform: string;
  format: string;
  viewEra: string | null;
  publishedAt: Date;
  /** Snapshots of the counted metric (views, or engaged views for own YouTube channels). */
  snapshots: SnapshotPoint[];
  currentViews: number;
  currentAgeHours: number;
  likes: number | null;
  comments: number | null;
};

export type ScoreRow = {
  videoId: string;
  agePoint: ScoreAgePoint;
  score: number;
  viewsAtAge: number;
  baselineMedian: number;
  baselineN: number;
  confidence: Confidence;
  velocityScore: number | null;
  engagementScore: number | null;
};

export type BaselineRow = {
  channelId: string;
  platform: string;
  format: string;
  viewEra: string | null;
  agePoint: ScoreAgePoint;
  metric: "views" | "velocity" | "engagement";
  median: number | null;
  p90: number | null;
  n: number;
};

export function groupKey(v: Pick<ScoringVideo, "format" | "viewEra">): string {
  return `${v.format}|${v.viewEra ?? ""}`;
}

/**
 * Comparison base of a target: the latest videos published before it (up to
 * max), completed with the closest later videos when fewer than min exist.
 * Candidates must already be in the same channel/format/era group.
 */
export function selectBase<T extends { id: string; publishedAt: Date }>(
  target: { id: string; publishedAt: Date },
  candidates: T[],
  options: { min?: number; max?: number } = {},
): T[] {
  const min = options.min ?? 10;
  const max = options.max ?? 20;
  const others = candidates.filter((c) => c.id !== target.id);
  const t = target.publishedAt.getTime();
  const before = others.filter((c) => c.publishedAt.getTime() <= t).sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  const after = others.filter((c) => c.publishedAt.getTime() > t).sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
  const base = before.slice(0, max);
  if (base.length < min) base.push(...after.slice(0, min - base.length));
  return base;
}

function velocityOf(v: ScoringVideo): number | null {
  const at48 = interpolateAt(v.snapshots, 48);
  if (!at48 || !isReliableInterpolation(at48, 48)) return null;
  return at48.value / 48;
}

function engagementOf(v: ScoringVideo): number | null {
  if (v.currentViews <= 0 || v.likes == null) return null;
  return (v.likes + (v.comments ?? 0)) / v.currentViews;
}

function ratio(value: number | null, base: (number | null)[]): number | null {
  if (value == null) return null;
  const m = median(base.filter((x): x is number => x != null));
  if (m == null || m <= 0) return null;
  return value / m;
}

/** Computes baselines and scores for all videos of ONE channel. */
export function computeChannelScores(videos: ScoringVideo[]): { scores: ScoreRow[]; baselines: BaselineRow[] } {
  const scores: ScoreRow[] = [];
  const baselines: BaselineRow[] = [];
  const groups = new Map<string, ScoringVideo[]>();
  for (const v of videos) {
    const k = groupKey(v);
    groups.set(k, [...(groups.get(k) ?? []), v]);
  }

  for (const group of groups.values()) {
    const sample = group[0]!;
    const isPreEra = sample.platform === "youtube" && sample.viewEra === PRE_ERA;
    const velocity = new Map(group.map((v) => [v.id, velocityOf(v)]));
    const engagement = new Map(group.map((v) => [v.id, engagementOf(v)]));

    for (const ap of AGE_POINTS) {
      const hours = AGE_POINT_HOURS[ap];
      const values = new Map<string, { value: number; reliable: boolean }>();
      for (const v of group) {
        if (v.currentAgeHours < hours) continue;
        const iv = interpolateAt(v.snapshots, hours);
        if (!iv) continue;
        values.set(v.id, { value: iv.value, reliable: isReliableInterpolation(iv, hours) });
      }
      const withValue = group.filter((v) => values.get(v.id)?.reliable);
      const latest = [...withValue].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()).slice(0, 20);
      baselines.push({
        channelId: sample.channelId,
        platform: sample.platform,
        format: sample.format,
        viewEra: sample.viewEra,
        agePoint: ap,
        metric: "views",
        median: median(latest.map((v) => values.get(v.id)!.value)),
        p90: quantile(latest.map((v) => values.get(v.id)!.value), 0.9),
        n: latest.length,
      });

      for (const v of group) {
        const own = values.get(v.id);
        if (!own || !own.reliable) continue;
        const base = selectBase(v, withValue);
        const baseValues = base.map((b) => values.get(b.id)!.value);
        const m = median(baseValues);
        if (m == null || m <= 0) continue;
        let confidence: Confidence = base.length < 5 ? "low" : "high";
        if (isPreEra) confidence = "approx";
        scores.push({
          videoId: v.id,
          agePoint: ap,
          score: own.value / m,
          viewsAtAge: own.value,
          baselineMedian: m,
          baselineN: base.length,
          confidence,
          velocityScore: ratio(velocity.get(v.id) ?? null, base.map((b) => velocity.get(b.id) ?? null)),
          engagementScore: ratio(engagement.get(v.id) ?? null, base.map((b) => engagement.get(b.id) ?? null)),
        });
      }
    }

    // Late discovery fallback: current views vs. median current views of the
    // channel's videos of comparable age (±25 %). Always "approx".
    for (const v of group) {
      const comparable = group.filter(
        (u) => u.id !== v.id && Math.abs(u.currentAgeHours - v.currentAgeHours) <= 0.25 * v.currentAgeHours,
      );
      const m = median(comparable.map((u) => u.currentViews));
      if (m == null || m <= 0 || comparable.length < 3) continue;
      scores.push({
        videoId: v.id,
        agePoint: "current_band",
        score: v.currentViews / m,
        viewsAtAge: v.currentViews,
        baselineMedian: m,
        baselineN: comparable.length,
        confidence: "approx",
        velocityScore: ratio(velocity.get(v.id) ?? null, comparable.map((u) => velocity.get(u.id) ?? null)),
        engagementScore: ratio(engagement.get(v.id) ?? null, comparable.map((u) => engagement.get(u.id) ?? null)),
      });
    }

    baselines.push({
      channelId: sample.channelId,
      platform: sample.platform,
      format: sample.format,
      viewEra: sample.viewEra,
      agePoint: "d1",
      metric: "velocity",
      median: median([...velocity.values()].filter((x): x is number => x != null)),
      p90: quantile([...velocity.values()].filter((x): x is number => x != null), 0.9),
      n: [...velocity.values()].filter((x) => x != null).length,
    });
    baselines.push({
      channelId: sample.channelId,
      platform: sample.platform,
      format: sample.format,
      viewEra: sample.viewEra,
      agePoint: "current_band",
      metric: "engagement",
      median: median([...engagement.values()].filter((x): x is number => x != null)),
      p90: quantile([...engagement.values()].filter((x): x is number => x != null), 0.9),
      n: [...engagement.values()].filter((x) => x != null).length,
    });
  }
  return { scores, baselines };
}

/** Order of preference of the age point used as "the" score of a video. */
const PRIMARY_ORDER: ScoreAgePoint[] = ["d7", "d30", "d3", "d1", "current_band"];

export function primaryScore<T extends { agePoint: ScoreAgePoint }>(rows: T[]): T | null {
  for (const ap of PRIMARY_ORDER) {
    const r = rows.find((x) => x.agePoint === ap);
    if (r) return r;
  }
  return null;
}

/** Percentile of each score within its size class (same age point). */
export function percentilesInClass(
  rows: { videoId: string; agePoint: ScoreAgePoint; score: number; sizeClass: SizeClass | null }[],
): Map<string, number | null> {
  const byBucket = new Map<string, number[]>();
  for (const r of rows) {
    const k = `${r.sizeClass ?? "none"}|${r.agePoint}`;
    byBucket.set(k, [...(byBucket.get(k) ?? []), r.score]);
  }
  const out = new Map<string, number | null>();
  for (const r of rows) {
    const pop = byBucket.get(`${r.sizeClass ?? "none"}|${r.agePoint}`) ?? [];
    out.set(`${r.videoId}|${r.agePoint}`, percentileRank(r.score, pop));
  }
  return out;
}

export type ScoreLevel = "exceptional" | "strong" | "watch" | "normal" | "under";

/** Display thresholds (to recalibrate on the real corpus after 1,000 videos). */
export function scoreLevel(score: number): ScoreLevel {
  if (score >= 10) return "exceptional";
  if (score >= 5) return "strong";
  if (score >= 2) return "watch";
  if (score <= 0.5) return "under";
  return "normal";
}

export const SCORE_LEVEL_LABELS: Record<ScoreLevel, string> = {
  exceptional: "exceptionnel",
  strong: "fort",
  watch: "à regarder",
  normal: "dans la norme",
  under: "sous la norme",
};
