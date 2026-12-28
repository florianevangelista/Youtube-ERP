/** French display labels shared by the screens. */
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";

const FORMATS: Record<string, string> = { long: "Long", short: "Court", live: "Direct", reel: "Reel", tiktok: "TikTok", carousel: "Carrousel", post: "Post" };
const CONFIDENCES: Record<string, string> = { low: "faible", medium: "moyenne", high: "élevée" };

export function platformLabel(p: string | null | undefined): string {
  return p ? (PLATFORM_LABELS[p as Platform] ?? p) : "—";
}

export function formatLabel(f: string | null | undefined): string {
  return f ? (FORMATS[f] ?? f) : "—";
}

export function confidenceLabel(c: string | null | undefined): string {
  return c ? (CONFIDENCES[c] ?? c) : "—";
}
