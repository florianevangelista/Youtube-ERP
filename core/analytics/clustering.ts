import { cosine, meanVector, normalize } from "./vector";

/**
 * Topic grouping: a video joins the closest group when the cosine similarity
 * exceeds the threshold (0.80 by default), otherwise it opens a new group.
 * Close groups are merged weekly.
 */
export type Cluster = { id: string; centroid: number[]; members: { id: string; similarity: number }[] };

export function assignToClusters(
  items: { id: string; vector: number[] }[],
  existing: Cluster[],
  options: { threshold?: number; newId: () => string },
): Cluster[] {
  const threshold = options.threshold ?? 0.8;
  const clusters: (Cluster & { vectors: number[][] })[] = existing.map((c) => ({
    ...c,
    members: [...c.members],
    vectors: [],
  }));
  for (const item of items) {
    let best: (typeof clusters)[number] | null = null;
    let bestSim = -Infinity;
    for (const c of clusters) {
      const s = cosine(item.vector, c.centroid);
      if (s > bestSim) {
        bestSim = s;
        best = c;
      }
    }
    if (best && bestSim >= threshold) {
      best.members.push({ id: item.id, similarity: bestSim });
      best.vectors.push(item.vector);
      // running mean of the centroid
      const n = best.members.length;
      best.centroid = normalize(best.centroid.map((x, i) => x + (item.vector[i]! - x) / n));
    } else {
      clusters.push({
        id: options.newId(),
        centroid: normalize(item.vector),
        members: [{ id: item.id, similarity: 1 }],
        vectors: [item.vector],
      });
    }
  }
  return clusters.map(({ vectors: _v, ...c }) => c);
}

/** Merges clusters whose centroids are at least `threshold` similar (greedy, largest first). */
export function mergeClusters(clusters: Cluster[], threshold = 0.8): { clusters: Cluster[]; merged: Map<string, string> } {
  const sorted = [...clusters].sort((a, b) => b.members.length - a.members.length);
  const out: Cluster[] = [];
  const merged = new Map<string, string>(); // absorbed id -> surviving id
  for (const c of sorted) {
    const target = out.find((o) => cosine(o.centroid, c.centroid) >= threshold);
    if (target) {
      const total = target.members.length + c.members.length;
      target.centroid = normalize(
        target.centroid.map((x, i) => (x * target.members.length + c.centroid[i]! * c.members.length) / total),
      );
      target.members.push(...c.members);
      merged.set(c.id, target.id);
    } else {
      out.push({ ...c, members: [...c.members] });
    }
  }
  return { clusters: out, merged };
}

export function recomputeCentroid(vectors: number[][]): number[] | null {
  const m = meanVector(vectors);
  return m ? normalize(m) : null;
}
