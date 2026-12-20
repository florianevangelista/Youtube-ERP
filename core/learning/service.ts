import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { evaluateRuleStatus, type RuleStatus } from "@/core/analytics/blending";
import { invalidateBrandContext } from "@/core/brand-context";

/**
 * Records an A/B test result (YouTube Test & Compare, Trial Reels...) and
 * updates the linked rules: a clear winner confirms the rules it supports,
 * contradicts the others.
 */
export async function recordAbTest(
  brandId: string,
  input: {
    kind: "title" | "thumbnail" | "combo";
    contentItemId: string | null;
    videoId: string | null;
    variants: { label: string; text: string; watchTimeShare?: number | null }[];
    winner: string | null;
    outcome: "winner" | "preferred" | "same" | "inconclusive";
    supportsRuleIds: string[];
    contradictsRuleIds: string[];
    source?: "ab_test" | "trial_reel";
  },
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ab_tests")
    .insert({
      brand_id: brandId,
      kind: input.kind,
      content_item_id: input.contentItemId,
      video_id: input.videoId,
      variants: asJson(input.variants),
      winner: input.winner,
      outcome: input.outcome,
      rule_ids: [...input.supportsRuleIds, ...input.contradictsRuleIds],
      result: asJson({ source: input.source ?? "ab_test", supports: input.supportsRuleIds, contradicts: input.contradictsRuleIds }),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (input.outcome === "winner") {
    const ids = [...input.supportsRuleIds, ...input.contradictsRuleIds];
    const { data: rules } = ids.length
      ? await admin.from("learned_rules").select("id, status, own_effect, own_n, niche_effect, evidence").eq("brand_id", brandId).in("id", ids)
      : { data: [] };
    for (const r of rules ?? []) {
      const status = evaluateRuleStatus({
        current: r.status as RuleStatus,
        abTestOutcome: input.supportsRuleIds.includes(r.id) ? "supports" : "contradicts",
        ownEffect: r.own_effect,
        ownN: r.own_n,
        nicheEffect: r.niche_effect,
      });
      const evidence = { ...((r.evidence as Record<string, unknown>) ?? {}), abTests: [...(((r.evidence as Record<string, unknown>)?.abTests as string[]) ?? []), data.id] };
      await admin.from("learned_rules").update({ status, evidence: asJson(evidence) }).eq("id", r.id);
    }
  }
  invalidateBrandContext(brandId);
  return data.id;
}

export async function setRuleStatus(brandId: string, ruleId: string, status: RuleStatus) {
  const admin = createAdminClient();
  await admin.from("learned_rules").update({ status }).eq("id", ruleId).eq("brand_id", brandId);
  invalidateBrandContext(brandId);
}

export async function decideRuleReview(brandId: string, reviewId: string, accept: boolean) {
  const admin = createAdminClient();
  const { data: review } = await admin.from("rule_reviews").select("*").eq("id", reviewId).eq("brand_id", brandId).maybeSingle();
  if (!review || review.decision !== "pending") return;
  if (accept) await setRuleStatus(brandId, review.rule_id, review.proposed_status as RuleStatus);
  await admin
    .from("rule_reviews")
    .update({ decision: accept ? "accepted" : "declined", decided_at: new Date().toISOString() })
    .eq("id", reviewId);
}

export async function concludeExperiment(brandId: string, experimentId: string, conclusion: string, outcome: "supports" | "contradicts" | "inconclusive") {
  const admin = createAdminClient();
  const { data: exp } = await admin.from("experiments").select("*").eq("id", experimentId).eq("brand_id", brandId).maybeSingle();
  if (!exp) throw new Error("Expérience introuvable");
  let ruleId = exp.rule_id;
  if (outcome !== "inconclusive") {
    if (ruleId) {
      const { data: rule } = await admin.from("learned_rules").select("*").eq("id", ruleId).single();
      if (rule) {
        const status = evaluateRuleStatus({
          current: rule.status as RuleStatus,
          experimentOutcome: outcome,
          ownEffect: rule.own_effect,
          ownN: rule.own_n,
          nicheEffect: rule.niche_effect,
        });
        await admin.from("learned_rules").update({ status }).eq("id", ruleId);
      }
    } else {
      const { data: rule } = await admin
        .from("learned_rules")
        .insert({
          brand_id: brandId,
          platform: exp.platform,
          scope: "script",
          statement: outcome === "supports" ? exp.hypothesis : `Infirmé : ${exp.hypothesis}`,
          status: outcome === "supports" ? "confirmed" : "rejected",
          source: "experiment",
          confidence: "medium",
          evidence: asJson({ experimentId }),
        })
        .select("id")
        .single();
      ruleId = rule?.id ?? null;
    }
  }
  await admin
    .from("experiments")
    .update({ status: "done", conclusion, result: asJson({ outcome }), rule_id: ruleId })
    .eq("id", experimentId);
  invalidateBrandContext(brandId);
}
