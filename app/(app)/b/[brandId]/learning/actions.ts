"use server";

import { z } from "zod";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { invalidateBrandContext } from "@/core/brand-context";
import { concludeExperiment, decideRuleReview, recordAbTest, setRuleStatus } from "@/core/learning/service";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";

const SCOPES = ["topic", "title", "thumbnail", "hook", "script", "visual", "cadence"] as const;
const opt = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s ? s : null;
};

export async function setRuleStatusAction(brandId: string, ruleId: string, status: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await setRuleStatus(brandId, ruleId, z.enum(["hypothesis", "confirmed", "rejected"]).parse(status));
  });
}

export async function addRuleAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const statement = String(formData.get("statement") ?? "").trim();
    if (!statement) throw new Error("Énoncé requis");
    const { error } = await createAdminClient().from("learned_rules").insert({
      brand_id: brandId,
      scope: z.enum(SCOPES).parse(formData.get("scope")),
      platform: opt(formData.get("platform")),
      format: opt(formData.get("format")),
      statement,
      status: "hypothesis",
      source: "manual",
      confidence: "low",
    });
    if (error) throw new Error(error.message);
    invalidateBrandContext(brandId);
  }, "Règle ajoutée (hypothèse).");
}

export async function decideReviewAction(brandId: string, reviewId: string, accept: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await decideRuleReview(brandId, reviewId, accept);
  }, accept ? "Proposition acceptée." : "Proposition refusée.");
}

export async function recordAbTestAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const variants = ["A", "B", "C"]
      .map((label) => {
        const text = String(formData.get(`variant${label}`) ?? "").trim();
        const shareRaw = String(formData.get(`share${label}`) ?? "").trim().replace(",", ".");
        const share = shareRaw ? Number(shareRaw) / 100 : null;
        if (share != null && (!Number.isFinite(share) || share < 0 || share > 1)) throw new FieldError(`share${label}`, "Entrez un pourcentage entre 0 et 100.");
        return { label, text, watchTimeShare: share };
      })
      .filter((v) => v.text);
    if (variants.length < 2) throw new FieldError(variants.some((v) => v.label === "A") ? "variantB" : "variantA", "Saisissez au moins deux variantes.");
    const outcome = z.enum(["winner", "preferred", "same", "inconclusive"]).parse(formData.get("outcome"));
    const winner = opt(formData.get("winner"));
    if ((outcome === "winner" || outcome === "preferred") && !variants.some((v) => v.label === winner)) throw new FieldError("winner", "Indiquez la variante gagnante.");
    await recordAbTest(brandId, {
      kind: z.enum(["title", "thumbnail", "combo"]).parse(formData.get("kind")),
      contentItemId: opt(formData.get("contentId")),
      videoId: null,
      variants,
      winner: outcome === "winner" || outcome === "preferred" ? winner : null,
      outcome,
      supportsRuleIds: formData.getAll("supports").map(String),
      contradictsRuleIds: formData.getAll("contradicts").map(String),
      source: formData.get("source") === "trial_reel" ? "trial_reel" : "ab_test",
    });
  }, "Résultat enregistré.");
}

export async function createExperimentAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const hypothesis = String(formData.get("hypothesis") ?? "").trim();
    const variable = String(formData.get("variable") ?? "").trim();
    if (!hypothesis || !variable) throw new Error("Hypothèse et variable requises");
    const { error } = await createAdminClient().from("experiments").insert({
      brand_id: brandId,
      hypothesis,
      variable,
      variants: asJson(String(formData.get("variants") ?? "").split("\n").map((s) => s.trim()).filter(Boolean)),
      platform: opt(formData.get("platform")),
      success_criterion: String(formData.get("criterion") ?? "").trim(),
      start_at: opt(formData.get("start")),
      end_at: opt(formData.get("end")),
      rule_id: opt(formData.get("ruleId")),
    });
    if (error) throw new Error(error.message);
  }, "Expérience planifiée.");
}

export async function setExperimentStatusAction(brandId: string, id: string, status: "running" | "cancelled"): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await createAdminClient().from("experiments").update({ status }).eq("id", id).eq("brand_id", brandId);
  });
}

export async function concludeExperimentAction(brandId: string, id: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const conclusion = String(formData.get("conclusion") ?? "").trim();
    if (!conclusion) throw new Error("Conclusion requise");
    await concludeExperiment(brandId, id, conclusion, z.enum(["supports", "contradicts", "inconclusive"]).parse(formData.get("outcome")));
  }, "Expérience conclue.");
}
