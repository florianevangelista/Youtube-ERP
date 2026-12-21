import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { formatEffect } from "@/core/analytics/blending";
import { runPrompt } from "@/core/llm/run-prompt";
import { generateReport } from "./reports";

function brandOf(payload: Record<string, unknown>): string {
  if (typeof payload.brandId !== "string") throw new PermanentJobError("brandId manquant");
  return payload.brandId;
}

/** Monthly review: Claude proposes status changes, the user decides. */
const rulesReview: JobHandler = async (payload, { admin }) => {
  const brandId = brandOf(payload);
  if (!hasEnv("ANTHROPIC_API_KEY")) return { result: asJson({ skipped: "ANTHROPIC_API_KEY absente" }) };
  const { data: rules } = await admin
    .from("learned_rules")
    .select("id, statement, status, source, niche_effect, niche_channels, own_effect, own_n, blended_effect, confidence, evidence")
    .eq("brand_id", brandId)
    .limit(80);
  if (!rules?.length) return { result: asJson({ skipped: "aucune règle" }) };
  const list = rules.map((r) => ({
    ruleId: r.id,
    statement: r.statement,
    status: r.status,
    source: r.source,
    nicheEffect: formatEffect(r.niche_effect),
    nicheChannels: r.niche_channels,
    ownEffect: formatEffect(r.own_effect),
    ownVideos: r.own_n,
    confidence: r.confidence,
    abTests: ((r.evidence as Record<string, unknown>)?.abTests as unknown[] | undefined)?.length ?? 0,
  }));
  const res = await runPrompt("rules.review", { rules: list }, { module: "learning", brandId });
  const valid = new Set(rules.map((r) => r.id));
  let created = 0;
  for (const p of res.output.proposals) {
    const rule = rules.find((r) => r.id === p.ruleId);
    if (!valid.has(p.ruleId) || !rule || rule.status === p.proposedStatus) continue;
    await admin.from("rule_reviews").insert({ brand_id: brandId, rule_id: p.ruleId, proposed_status: p.proposedStatus, reason: p.reason });
    created++;
  }
  return { result: asJson({ proposals: created }) };
};

const handlers: Record<string, JobHandler> = {
  "report.weekly": async (payload) => ({ result: asJson(await generateReport(brandOf(payload), "weekly")) }),
  "report.monthly": async (payload) => ({ result: asJson(await generateReport(brandOf(payload), "monthly")) }),
  "rules.review": rulesReview,
};

export default handlers;
