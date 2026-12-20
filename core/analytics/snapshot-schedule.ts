/**
 * Snapshot calendar of a video:
 *  - every 6 h during the first 72 h,
 *  - then every day until D+30,
 *  - then every week until D+90,
 *  - then stop. The brand's own videos keep a monthly capture.
 * Times are boundaries counted from the publication date.
 */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function scheduleBoundaries(publishedAt: Date, isOwn: boolean, horizonDays = 400): Date[] {
  const p = publishedAt.getTime();
  const out: number[] = [];
  for (let h = 6; h <= 72; h += 6) out.push(p + h * HOUR);
  for (let d = 4; d <= 30; d++) out.push(p + d * DAY);
  for (let d = 37; d < 90; d += 7) out.push(p + d * DAY);
  out.push(p + 90 * DAY);
  if (isOwn) for (let d = 120; d <= horizonDays; d += 30) out.push(p + d * DAY);
  return out.map((t) => new Date(t));
}

/**
 * Next capture strictly after `after`. Returns null when tracking has stopped
 * (tracked video older than 90 days). Own videos older than the horizon keep
 * a monthly capture from `after`.
 */
export function nextSnapshotAt(publishedAt: Date, after: Date, isOwn: boolean): Date | null {
  const a = after.getTime();
  const ageDays = (a - publishedAt.getTime()) / DAY;
  if (!isOwn && ageDays >= 90) return null;
  if (isOwn && ageDays >= 390) return new Date(a + 30 * DAY);
  for (const b of scheduleBoundaries(publishedAt, isOwn)) {
    if (b.getTime() > a) return b;
  }
  return isOwn ? new Date(a + 30 * DAY) : null;
}

export function ageHours(publishedAt: Date, at: Date): number {
  return Math.max(0, (at.getTime() - publishedAt.getTime()) / HOUR);
}
