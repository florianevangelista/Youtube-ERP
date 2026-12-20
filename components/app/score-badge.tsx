import { Badge } from "@/components/ui/badge";
import { scoreLevel, SCORE_LEVEL_LABELS } from "@/core/analytics/outlier";
import { fmtScore } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLORS = {
  exceptional: "bg-purple-600 text-white",
  strong: "bg-green-600 text-white",
  watch: "bg-amber-500 text-white",
  normal: "bg-secondary text-secondary-foreground",
  under: "bg-red-100 text-red-800",
} as const;

export function ScoreBadge({ score, confidence, agePoint }: { score: number | null | undefined; confidence?: string | null; agePoint?: string | null }) {
  if (score == null) return <span className="text-xs text-muted-foreground">—</span>;
  const level = scoreLevel(score);
  const title = `${SCORE_LEVEL_LABELS[level]}${agePoint ? ` · ${agePoint}` : ""}${confidence === "approx" ? " · approximatif" : confidence === "low" ? " · base courte" : ""}`;
  return (
    <Badge title={title} className={cn("font-mono", COLORS[level], confidence && confidence !== "high" && "opacity-70")}>
      {fmtScore(score)}
      {confidence === "approx" ? " ≈" : confidence === "low" ? " ?" : ""}
    </Badge>
  );
}
