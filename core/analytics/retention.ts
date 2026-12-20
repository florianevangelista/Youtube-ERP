import { median } from "./stats";

/**
 * Retention learning: the 100-point YouTube retention curve is aligned with
 * the script blocks (position estimated by cumulative word count, or given by
 * chapters), then drops, rewatches and the initial drop-off are detected.
 */
export type BlockSpan = { blockId: string; start: number; end: number }; // ratios of the video duration

export function alignBlocks(blocks: { id: string; words: number }[], chapters?: { blockId: string; startRatio: number }[]): BlockSpan[] {
  if (chapters && chapters.length > 0) {
    const sorted = [...chapters].sort((a, b) => a.startRatio - b.startRatio);
    return sorted.map((c, i) => ({ blockId: c.blockId, start: c.startRatio, end: sorted[i + 1]?.startRatio ?? 1 }));
  }
  const total = blocks.reduce((s, b) => s + Math.max(0, b.words), 0);
  if (total === 0) return [];
  let acc = 0;
  return blocks.map((b) => {
    const start = acc / total;
    acc += Math.max(0, b.words);
    return { blockId: b.id, start, end: acc / total };
  });
}

export type RetentionEvent = {
  kind: "drop" | "rewatch";
  index: number; // 0-99 position on the curve
  ratio: number;
  magnitude: number; // retention points lost (drop) or gained (rewatch)
  blockId: string | null;
};

/**
 * A drop is a slope steeper than the video's median slope times `factor`
 * (adjustable threshold); a rewatch is a rise of the curve.
 */
export function detectEvents(curve: number[], spans: BlockSpan[], factor = 2): RetentionEvent[] {
  if (curve.length < 3) return [];
  const slopes: number[] = [];
  for (let i = 1; i < curve.length; i++) slopes.push(curve[i]! - curve[i - 1]!);
  const negative = slopes.filter((s) => s < 0).map((s) => -s);
  const med = median(negative) ?? 0;
  const events: RetentionEvent[] = [];
  const blockAt = (ratio: number) => spans.find((s) => ratio >= s.start && ratio < s.end)?.blockId ?? spans[spans.length - 1]?.blockId ?? null;
  slopes.forEach((s, i) => {
    const ratio = (i + 1) / curve.length;
    if (s < 0 && med > 0 && -s > med * factor && i > 0) {
      events.push({ kind: "drop", index: i + 1, ratio, magnitude: -s, blockId: blockAt(ratio) });
    } else if (s > 0.005) {
      events.push({ kind: "rewatch", index: i + 1, ratio, magnitude: s, blockId: blockAt(ratio) });
    }
  });
  return events;
}

/** Retention at a time point (30 s for long formats, 3 s for short ones). */
export function retentionAt(curve: number[], durationS: number, seconds: number): number | null {
  if (curve.length === 0 || durationS <= 0) return null;
  const ratio = Math.min(1, seconds / durationS);
  const pos = ratio * (curve.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return curve[lo]! + (curve[hi]! - curve[lo]!) * (pos - lo);
}

export function initialRetention(curve: number[], durationS: number, format: "short" | "long"): number | null {
  return retentionAt(curve, durationS, format === "short" ? 3 : 30);
}
