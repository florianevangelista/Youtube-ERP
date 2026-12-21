/**
 * Code checks of a visual plan: allowed shot types (declared resources),
 * maximum shot duration, a contrasting visual in the first 2 seconds.
 */
export type ShotType = "face_camera" | "illustration" | "motion_design" | "screen_capture" | "stock_archive" | "full_screen_text";

export type Resources = { faceCamera: boolean; stockFootage: boolean; motionDesign: boolean; screenCaptures: boolean; illustrations: boolean };

export function allowedShotTypes(r: Resources): ShotType[] {
  const out: ShotType[] = ["full_screen_text"];
  if (r.faceCamera) out.push("face_camera");
  if (r.illustrations) out.push("illustration");
  if (r.motionDesign) out.push("motion_design");
  if (r.screenCaptures) out.push("screen_capture");
  if (r.stockFootage) out.push("stock_archive");
  return out;
}

export function defaultMaxShotSeconds(format: "short" | "long"): number {
  return format === "short" ? 4 : 10;
}

/** Spoken duration of a segment from its word count and the identity's words per minute. */
export function spokenSeconds(text: string, wpm: number): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.round(((words / Math.max(60, wpm)) * 60) * 10) / 10;
}

export type VisualSegmentLite = { blockId: string; shotType: string; durationSeconds: number };
export type VisualIssue = { index: number | null; code: string; message: string };

export function checkVisualPlan(segments: VisualSegmentLite[], opts: { allowed: string[]; maxShotSeconds: number; targetSeconds?: { min: number; max: number } | null }): {
  issues: VisualIssue[];
  totalSeconds: number;
  shotChanges: number;
  averageShotSeconds: number | null;
} {
  const issues: VisualIssue[] = [];
  segments.forEach((s, i) => {
    if (!opts.allowed.includes(s.shotType)) issues.push({ index: i, code: "resource", message: `Segment ${i + 1} : type de plan non disponible pour la marque (${s.shotType})` });
    if (s.durationSeconds > opts.maxShotSeconds) issues.push({ index: i, code: "too_long", message: `Segment ${i + 1} : ${s.durationSeconds} s, au-delà du maximum de ${opts.maxShotSeconds} s` });
  });
  const first = segments[0];
  if (first && first.durationSeconds > 2 && segments[1]?.shotType === first.shotType) {
    issues.push({ index: 0, code: "hook_visual", message: "L'accroche doit imposer un visuel qui tranche dans les 2 premières secondes" });
  }
  const totalSeconds = Math.round(segments.reduce((s, x) => s + x.durationSeconds, 0));
  let shotChanges = 0;
  for (let i = 1; i < segments.length; i++) if (segments[i]!.shotType !== segments[i - 1]!.shotType) shotChanges++;
  if (opts.targetSeconds && (totalSeconds < opts.targetSeconds.min * 0.8 || totalSeconds > opts.targetSeconds.max * 1.2)) {
    issues.push({ index: null, code: "duration", message: `Durée totale ${totalSeconds} s, hors de la cible ${opts.targetSeconds.min}-${opts.targetSeconds.max} s` });
  }
  return { issues, totalSeconds, shotChanges, averageShotSeconds: segments.length ? Math.round((totalSeconds / segments.length) * 10) / 10 : null };
}

/** CSV (semicolon separated, for French spreadsheets) of rows of cells. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c == null ? "" : String(c);
          return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(";"),
    )
    .join("\r\n");
}
