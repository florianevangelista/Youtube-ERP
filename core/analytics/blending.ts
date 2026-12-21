/**
 * Niche / brand weighting:  E = (n_brand * E_brand + k * E_niche) / (n_brand + k)
 * Effects are log ratios so they can be averaged. Default k = 15: after about
 * fifteen videos on a format, the brand's data weigh as much as the niche.
 */
export const DEFAULT_K = 15;

export function blendEffects(params: {
  nicheEffect: number | null;
  ownEffect: number | null;
  ownN: number;
  k?: number;
}): number | null {
  const k = params.k ?? DEFAULT_K;
  const { nicheEffect, ownEffect } = params;
  const n = Math.max(0, params.ownN);
  if (ownEffect == null || n === 0) return nicheEffect;
  if (nicheEffect == null) return ownEffect;
  return (n * ownEffect + k * nicheEffect) / (n + k);
}

/** Weight of the brand's own data in the blend, in [0, 1). */
export function ownWeight(ownN: number, k = DEFAULT_K): number {
  const n = Math.max(0, ownN);
  return n / (n + k);
}

export type RuleStatus = "hypothesis" | "confirmed" | "rejected";

/**
 * Status rules: a rule is confirmed by an A/B test with a clear winner, by a
 * conclusive experiment, or by a consistent effect on at least 10 brand
 * videos. Rejected when a test contradicts it. Otherwise it stays a hypothesis.
 */
export function evaluateRuleStatus(params: {
  current: RuleStatus;
  abTestOutcome?: "supports" | "contradicts" | null;
  experimentOutcome?: "supports" | "contradicts" | null;
  ownEffect: number | null;
  ownN: number;
  nicheEffect: number | null;
  minEffect?: number;
}): RuleStatus {
  if (params.abTestOutcome === "contradicts" || params.experimentOutcome === "contradicts") return "rejected";
  if (params.abTestOutcome === "supports" || params.experimentOutcome === "supports") return "confirmed";
  const minEffect = params.minEffect ?? Math.log(1.1);
  if (params.ownEffect != null && params.ownN >= 10 && Math.abs(params.ownEffect) >= minEffect) {
    const sameSign = params.nicheEffect == null || Math.sign(params.nicheEffect) === Math.sign(params.ownEffect);
    if (sameSign) return "confirmed";
  }
  return params.current === "rejected" ? "rejected" : params.current === "confirmed" ? "confirmed" : "hypothesis";
}

/** Formats a log-ratio effect as a percentage change ("+12 %"). */
export function formatEffect(logEffect: number | null): string {
  if (logEffect == null) return "n/d";
  const pct = (Math.exp(logEffect) - 1) * 100;
  const rounded = Math.round(pct);
  return `${rounded >= 0 ? "+" : ""}${rounded} %`;
}
