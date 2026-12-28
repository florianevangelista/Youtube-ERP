import { Badge } from "@/components/ui/badge";
import { scoreLevel, SCORE_LEVEL_LABELS } from "@/core/analytics/outlier";
import { fmtScore } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLORS = {
  exceptional: "bg-exceptional text-white",
  strong: "bg-success text-white",
  watch: "bg-warning-soft text-warning",
  normal: "bg-secondary text-secondary-foreground",
  under: "bg-danger-soft text-danger",
} as const;

/** Meaning written next to the number, so colour is never the only cue. */
const SHORT_LABELS = { exceptional: "exceptionnel", strong: "fort", watch: "à regarder", normal: "", under: "faible" } as const;

export function ScoreBadge({ score, confidence, agePoint }: { score: number | null | undefined; confidence?: string | null; agePoint?: string | null }) {
  if (score == null) return <span className="text-xs text-muted-foreground">—</span>;
  const level = scoreLevel(score);
  const title = `${SCORE_LEVEL_LABELS[level]}${agePoint ? ` · ${agePoint}` : ""}${confidence === "approx" ? " · approximatif" : confidence === "low" ? " · base courte" : ""}`;
  return (
    <Badge title={title} className={cn("tabular-nums", COLORS[level], confidence && confidence !== "high" && "border-dashed border-current")}>
      {fmtScore(score)} {SHORT_LABELS[level]}
      {confidence === "approx" ? " (approx.)" : confidence === "low" ? " (base courte)" : ""}
    </Badge>
  );
}
