import "server-only";
import { createAdminClient } from "@/core/db/admin";
import type { VisualIssue } from "@/core/analytics/visual-checks";
import type { VisualSegment } from "@/prompts/schemas";

export const SHOT_LABELS: Record<string, string> = {
  face_camera: "Face caméra",
  illustration: "Plan d'illustration",
  motion_design: "Motion design / graphique",
  screen_capture: "Capture d'écran",
  stock_archive: "Archive / banque d'images",
  full_screen_text: "Texte plein écran",
};

export type PlanChecks = { issues: VisualIssue[]; totalSeconds: number; shotChanges: number; averageShotSeconds: number | null; maxShotSeconds: number; allowed: string[]; wpm: number };

export async function latestPlan(brandId: string, contentId: string) {
  const { data } = await createAdminClient()
    .from("visual_plans")
    .select("*")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId)
    .order("version", { ascending: false })
    .limit(1);
  const row = data?.[0];
  if (!row) return null;
  return { ...row, segments: (row.segments ?? []) as unknown as VisualSegment[], checks: row.checks as unknown as PlanChecks | null };
}

/** Shots to film grouped by location, and visuals to find or create. */
export function deliverables(segments: VisualSegment[]) {
  const byLocation = new Map<string, { index: number; s: VisualSegment }[]>();
  const toCreate: { index: number; s: VisualSegment }[] = [];
  segments.forEach((s, index) => {
    if (s.shotType === "face_camera" || s.shotType === "illustration") {
      const key = s.location?.trim() || "Lieu non précisé";
      byLocation.set(key, [...(byLocation.get(key) ?? []), { index, s }]);
    } else {
      toCreate.push({ index, s });
    }
  });
  return { byLocation: [...byLocation.entries()], toCreate };
}
