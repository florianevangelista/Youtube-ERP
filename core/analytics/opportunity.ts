import { clamp, rankNormalize } from "./stats";
import { ownWeight } from "./blending";

/**
 * Opportunity score of a topic:  O = F^wF × R^wR × A^wA × (1 − Sat)^wS × N
 * Each component is brought into [0, 1].
 */
export type OpportunityWeights = { wF: number; wR: number; wA: number; wS: number };
export const DEFAULT_WEIGHTS: OpportunityWeights = { wF: 1, wR: 0.7, wA: 1, wS: 0.5 };

export type ClusterVideo = {
  videoId: string;
  channelId: string;
  score: number | null;
  percentileInClass: number | null;
  ageDays: number;
  velocityScore: number | null;
};

/**
 * Raw strength: sum of log2(score) of the videos at 2× or more, weighted by
 * their percentile in their size class, with a bonus for distinct channels
 * (a topic that works on 4 channels beats one that works 4 times on one).
 */
export function rawStrength(videos: ClusterVideo[]): number {
  const strong = videos.filter((v) => v.score != null && v.score >= 2);
  if (strong.length === 0) return 0;
  const sum = strong.reduce((s, v) => s + Math.log2(v.score!) * ((v.percentileInClass ?? 50) / 100), 0);
  const distinct = new Set(strong.map((v) => v.channelId)).size;
  return sum * (1 + 0.25 * (distinct - 1));
}

/** Strength normalized by rank among the brand's groups (clusters with no strong video get 0). */
export function normalizeStrengths(raw: number[]): number[] {
  const ranks = rankNormalize(raw);
  return raw.map((r, i) => (r <= 0 ? 0 : ranks[i]!));
}

/**
 * Freshness: exponential decay with the age of strong videos (half-life 30
 * days by default), averaged, plus a bonus when videos under 7 days have a
 * 48 h velocity of 2× or more.
 */
export function freshness(videos: ClusterVideo[], halfLifeDays = 30): number {
  const strong = videos.filter((v) => v.score != null && v.score >= 2);
  if (strong.length === 0) return 0;
  const decay = strong.reduce((s, v) => s + Math.pow(0.5, Math.max(0, v.ageDays) / halfLifeDays), 0) / strong.length;
  const fastRecent = videos.some((v) => v.ageDays < 7 && v.velocityScore != null && v.velocityScore >= 2);
  return clamp(decay + (fastRecent ? 0.2 : 0));
}

/** Cosine similarity mapped to [0, 1] (negative similarity → 0). */
export function similarityToUnit(sim: number | null): number {
  if (sim == null || !Number.isFinite(sim)) return 0;
  return clamp(sim);
}

/**
 * Fit: similarity of the group centre to the niche fingerprint, blended with
 * the similarity to the brand's outperforming videos once the brand has 10
 * published videos, with a weight that grows like the niche/brand blending.
 */
export function adequacy(params: { nicheSimilarity: number | null; ownWinnersSimilarity: number | null; ownPublished: number; k?: number }): number {
  const niche = similarityToUnit(params.nicheSimilarity);
  if (params.ownPublished < 10 || params.ownWinnersSimilarity == null) return niche;
  const w = ownWeight(params.ownPublished, params.k);
  return clamp((1 - w) * niche + w * similarityToUnit(params.ownWinnersSimilarity));
}

/** Saturation: share of the group's videos of the last 30 days scoring below 1. */
export function saturation(videos: ClusterVideo[]): number {
  const recent = videos.filter((v) => v.ageDays <= 30 && v.score != null);
  if (recent.length === 0) return 0;
  return recent.filter((v) => v.score! < 1).length / recent.length;
}

/** Novelty: 0.3 when the brand already published on the topic in the last 90 days (similarity >= 0.85). */
export function novelty(maxSimilarityToRecentOwnContent: number | null): number {
  return maxSimilarityToRecentOwnContent != null && maxSimilarityToRecentOwnContent >= 0.85 ? 0.3 : 1;
}

export type OpportunityComponents = { F: number; R: number; A: number; Sat: number; N: number };

export function opportunityScore(c: OpportunityComponents, weights: OpportunityWeights = DEFAULT_WEIGHTS): number {
  const pow = (x: number, w: number) => (w === 0 ? 1 : Math.pow(clamp(x), w));
  return pow(c.F, weights.wF) * pow(c.R, weights.wR) * pow(c.A, weights.wA) * pow(1 - c.Sat, weights.wS) * clamp(c.N);
}
