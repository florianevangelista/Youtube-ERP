import "server-only";
import { serverEnv } from "./env";
import { createAdminClient } from "@/core/db/admin";

/**
 * Claude models are configured, never hard-coded in feature code:
 * environment variables give the defaults, the global settings screen can
 * override them (app_config key "models").
 */
export type ModelTier = "opus" | "sonnet" | "haiku";

export const MODEL_TIERS: ModelTier[] = ["opus", "sonnet", "haiku"];

export const TIER_LABELS: Record<ModelTier, string> = {
  opus: "Opus : scripts, identité d'écriture, synthèses",
  sonnet: "Sonnet : analyses, titres, miniatures, plans visuels, rapports",
  haiku: "Haiku : enrichissement en masse, classements simples",
};

const ENV_KEYS = {
  opus: "CLAUDE_MODEL_OPUS",
  sonnet: "CLAUDE_MODEL_SONNET",
  haiku: "CLAUDE_MODEL_HAIKU",
} as const;

/** USD per million tokens. Used for cost estimates in llm_calls only. */
export type ModelPricing = { input: number; output: number; cacheRead: number; cacheWrite: number };

const PRICING_BY_FAMILY: Record<ModelTier, ModelPricing> = {
  opus: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  sonnet: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  haiku: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export function pricingForModel(model: string): ModelPricing {
  if (model.includes("opus")) return PRICING_BY_FAMILY.opus;
  if (model.includes("haiku")) return PRICING_BY_FAMILY.haiku;
  return PRICING_BY_FAMILY.sonnet;
}

export function estimateCost(
  model: string,
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number },
): number {
  const p = pricingForModel(model);
  return (
    (usage.input * p.input + usage.output * p.output + usage.cacheRead * p.cacheRead + usage.cacheWrite * p.cacheWrite) /
    1_000_000
  );
}

export function envModelDefaults(): Record<ModelTier, string | undefined> {
  const env = serverEnv();
  return {
    opus: env[ENV_KEYS.opus],
    sonnet: env[ENV_KEYS.sonnet],
    haiku: env[ENV_KEYS.haiku],
  };
}

let overrideCache: { at: number; value: Partial<Record<ModelTier, string>> } | null = null;

async function loadOverrides(): Promise<Partial<Record<ModelTier, string>>> {
  if (overrideCache && Date.now() - overrideCache.at < 60_000) return overrideCache.value;
  const admin = createAdminClient();
  const { data } = await admin.from("app_config").select("value").eq("key", "models").maybeSingle();
  const value = (data?.value ?? {}) as Partial<Record<ModelTier, string>>;
  overrideCache = { at: Date.now(), value };
  return value;
}

export function clearModelOverrideCache() {
  overrideCache = null;
}

export class ModelNotConfiguredError extends Error {
  constructor(tier: ModelTier) {
    super(`Aucun modèle Claude configuré pour le niveau « ${tier} » (variable ${ENV_KEYS[tier]}).`);
    this.name = "ModelNotConfiguredError";
  }
}

export async function resolveModel(tier: ModelTier): Promise<string> {
  const overrides = await loadOverrides();
  const model = overrides[tier] ?? envModelDefaults()[tier];
  if (!model) throw new ModelNotConfiguredError(tier);
  return model;
}

export async function resolveAllModels(): Promise<Record<ModelTier, { model: string | null; source: "override" | "env" | "none" }>> {
  const overrides = await loadOverrides();
  const env = envModelDefaults();
  const out = {} as Record<ModelTier, { model: string | null; source: "override" | "env" | "none" }>;
  for (const tier of MODEL_TIERS) {
    const o = overrides[tier];
    const e = env[tier];
    out[tier] = o ? { model: o, source: "override" } : e ? { model: e, source: "env" } : { model: null, source: "none" };
  }
  return out;
}
