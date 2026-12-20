/**
 * Frozen age points (D+1, D+3, D+7, D+30) computed by linear interpolation
 * between the two snapshots that frame them. A video has 0 views at
 * publication, so (0 h, 0 views) is always a valid lower bound.
 */
export type AgePoint = "d1" | "d3" | "d7" | "d30";

export const AGE_POINT_HOURS: Record<AgePoint, number> = { d1: 24, d3: 72, d7: 168, d30: 720 };
export const AGE_POINTS: AgePoint[] = ["d1", "d3", "d7", "d30"];

export type SnapshotPoint = { ageHours: number; views: number };

export type InterpolatedValue = { value: number; exact: boolean; gapHours: number };

export function interpolateAt(
  snapshots: SnapshotPoint[],
  targetHours: number,
  options: { assumeZeroAtPublication?: boolean } = {},
): InterpolatedValue | null {
  const assumeZero = options.assumeZeroAtPublication ?? true;
  const pts = [...snapshots]
    .filter((s) => Number.isFinite(s.ageHours) && Number.isFinite(s.views))
    .sort((a, b) => a.ageHours - b.ageHours);
  if (assumeZero && (pts.length === 0 || pts[0]!.ageHours > 0)) pts.unshift({ ageHours: 0, views: 0 });

  let before: SnapshotPoint | null = null;
  let after: SnapshotPoint | null = null;
  for (const p of pts) {
    if (p.ageHours === targetHours) return { value: p.views, exact: true, gapHours: 0 };
    if (p.ageHours < targetHours) before = p;
    else if (!after) after = p;
  }
  if (!before || !after) return null;
  const span = after.ageHours - before.ageHours;
  const t = (targetHours - before.ageHours) / span;
  // views are cumulative: keep the interpolation monotonic
  const value = before.views + t * Math.max(0, after.views - before.views);
  return { value, exact: false, gapHours: span };
}

/**
 * An interpolation is reliable when the framing snapshots are close enough:
 * within max(12 h, 50 % of the target age).
 */
export function isReliableInterpolation(v: InterpolatedValue, targetHours: number): boolean {
  return v.exact || v.gapHours <= Math.max(12, targetHours * 0.5);
}

export function agePointValues(snapshots: SnapshotPoint[]): Partial<Record<AgePoint, InterpolatedValue>> {
  const out: Partial<Record<AgePoint, InterpolatedValue>> = {};
  for (const ap of AGE_POINTS) {
    const v = interpolateAt(snapshots, AGE_POINT_HOURS[ap]);
    if (v) out[ap] = v;
  }
  return out;
}
