import { cosine } from "./vector";
import { findForbidden } from "./script-checks";

/**
 * Title scoring. The model eliminates and prioritizes; the A/B test decides.
 *  - < ~200 scored niche titles: qualitative ranking by Claude (low confidence)
 *  - >= ~200: nearest neighbours (similarity-weighted mean of log score of the
 *    25 closest niche titles, same format, era B)
 *  - >= ~1,000: ridge regression on embeddings, kept only if it beats kNN on
 *    held-out pairwise accuracy within channels.
 */
export const KNN_MIN_TITLES = 200;
export const RIDGE_MIN_TITLES = 1000;

export type ScoredTitle = { id: string; channelId: string; vector: number[]; score: number };

export function filterTitle(text: string, opts: { maxLength?: number; forbidden?: string[] }): string | null {
  const max = opts.maxLength ?? 100;
  if (text.trim().length === 0) return "vide";
  if (text.length > max) return `plus de ${max} caractères`;
  const forbidden = findForbidden(text, opts.forbidden ?? []);
  if (forbidden.length > 0) return `mot interdit : ${forbidden.join(", ")}`;
  return null;
}

/** Indices to drop as near-duplicates (similarity >= threshold to an earlier kept title). */
export function nearDuplicates(vectors: number[][], threshold = 0.92): Set<number> {
  const drop = new Set<number>();
  for (let i = 0; i < vectors.length; i++) {
    if (drop.has(i)) continue;
    for (let j = i + 1; j < vectors.length; j++) {
      if (!drop.has(j) && cosine(vectors[i]!, vectors[j]!) >= threshold) drop.add(j);
    }
  }
  return drop;
}

export function knnPredict(query: number[], corpus: ScoredTitle[], k = 25): { logScore: number; neighbours: number } | null {
  if (corpus.length === 0) return null;
  const sims = corpus
    .map((t) => ({ t, s: cosine(query, t.vector) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .filter((x) => x.s > 0);
  const wsum = sims.reduce((s, x) => s + x.s, 0);
  if (wsum === 0) return null;
  const logScore = sims.reduce((s, x) => s + x.s * Math.log(Math.max(1e-6, x.t.score)), 0) / wsum;
  return { logScore, neighbours: sims.length };
}

/** Solves (XᵀX + λI) w = Xᵀy with a Cholesky decomposition (primal form, d = embedding size). */
export function fitRidge(X: number[][], y: number[], lambda = 1): { weights: number[]; bias: number } {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const yMean = y.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const A = new Float64Array(d * d);
  const b = new Float64Array(d);
  for (let r = 0; r < n; r++) {
    const row = X[r]!;
    const target = y[r]! - yMean;
    for (let i = 0; i < d; i++) {
      const xi = row[i]!;
      if (xi === 0) continue;
      b[i]! += xi * target;
      const base = i * d;
      for (let j = i; j < d; j++) A[base + j]! += xi * row[j]!;
    }
  }
  for (let i = 0; i < d; i++) {
    A[i * d + i]! += lambda;
    for (let j = 0; j < i; j++) A[i * d + j] = A[j * d + i]!;
  }
  // Cholesky: A = L Lᵀ (in place, lower triangle)
  for (let j = 0; j < d; j++) {
    let sum = A[j * d + j]!;
    for (let k = 0; k < j; k++) sum -= A[j * d + k]! * A[j * d + k]!;
    const diag = Math.sqrt(Math.max(sum, 1e-12));
    A[j * d + j] = diag;
    for (let i = j + 1; i < d; i++) {
      let s = A[i * d + j]!;
      for (let k = 0; k < j; k++) s -= A[i * d + k]! * A[j * d + k]!;
      A[i * d + j] = s / diag;
    }
  }
  const z = new Float64Array(d);
  for (let i = 0; i < d; i++) {
    let s = b[i]!;
    for (let k = 0; k < i; k++) s -= A[i * d + k]! * z[k]!;
    z[i] = s / A[i * d + i]!;
  }
  const w = new Float64Array(d);
  for (let i = d - 1; i >= 0; i--) {
    let s = z[i]!;
    for (let k = i + 1; k < d; k++) s -= A[k * d + i]! * w[k]!;
    w[i] = s / A[i * d + i]!;
  }
  return { weights: Array.from(w), bias: yMean };
}

export function ridgePredict(model: { weights: number[]; bias: number }, x: number[]): number {
  let s = model.bias;
  for (let i = 0; i < model.weights.length; i++) s += model.weights[i]! * (x[i] ?? 0);
  return s;
}

/** Share of correctly ordered pairs of titles from the same channel. */
export function pairwiseAccuracy(items: { channelId: string; actual: number; predicted: number }[]): number | null {
  let ok = 0;
  let total = 0;
  const byChannel = new Map<string, typeof items>();
  for (const it of items) byChannel.set(it.channelId, [...(byChannel.get(it.channelId) ?? []), it]);
  for (const group of byChannel.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        if (a.actual === b.actual) continue;
        total++;
        if (Math.sign(a.actual - b.actual) === Math.sign(a.predicted - b.predicted)) ok++;
      }
    }
  }
  return total === 0 ? null : ok / total;
}

/** Deterministic split of a corpus by channel (20 % of channels held out). */
export function holdoutSplit(corpus: ScoredTitle[], share = 0.2): { train: ScoredTitle[]; test: ScoredTitle[] } {
  const channels = [...new Set(corpus.map((c) => c.channelId))].sort();
  const testChannels = new Set(channels.filter((_, i) => i % Math.round(1 / share) === 0));
  return {
    train: corpus.filter((c) => !testChannels.has(c.channelId)),
    test: corpus.filter((c) => testChannels.has(c.channelId)),
  };
}

export type RankableTitle = { index: number; vector: number[]; structure: string; score: number };

/**
 * Picks the best `count` titles with different structures and a similarity
 * below `maxSimilarity` between them (diverse variants make A/B tests conclusive).
 */
export function selectDiverseTop(titles: RankableTitle[], count = 3, maxSimilarity = 0.85): number[] {
  const sorted = [...titles].sort((a, b) => b.score - a.score);
  const picked: RankableTitle[] = [];
  for (const t of sorted) {
    if (picked.length >= count) break;
    if (picked.some((p) => p.structure === t.structure)) continue;
    if (picked.some((p) => cosine(p.vector, t.vector) >= maxSimilarity)) continue;
    picked.push(t);
  }
  // relax the structure constraint if not enough
  for (const t of sorted) {
    if (picked.length >= count) break;
    if (picked.includes(t)) continue;
    if (picked.some((p) => cosine(p.vector, t.vector) >= maxSimilarity)) continue;
    picked.push(t);
  }
  return picked.map((p) => p.index);
}

export function confidenceFromMethod(method: "claude" | "knn" | "ridge", neighbours?: number): "low" | "medium" | "high" {
  if (method === "claude") return "low";
  if (method === "ridge") return "high";
  return (neighbours ?? 0) >= 20 ? "medium" : "low";
}
