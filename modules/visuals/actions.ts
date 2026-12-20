"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { getBrandContext, rulesFor, rulesToPrompt, visualIdentityToPrompt } from "@/core/brand-context";
import { RESOURCE_LABELS } from "@/core/brands/settings";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { getContent, scriptMaterial, updateContent } from "@/core/contents/service";
import { templateFormatFor } from "@/core/identities/format-templates";
import { searchLibrary } from "@/core/library/service";
import { runPrompt } from "@/core/llm/run-prompt";
import { DEFAULT_WPM, defaultTargetSeconds } from "@/core/analytics/script-checks";
import { allowedShotTypes, checkVisualPlan, defaultMaxShotSeconds, spokenSeconds } from "@/core/analytics/visual-checks";
import { safeAction, type ActionResult } from "@/lib/action";
import type { VisualSegment } from "@/prompts/schemas";
import { SHOT_LABELS, type PlanChecks } from "./plan";

async function planContext(brandId: string, contentId: string) {
  const content = await getContent(brandId, contentId);
  if (!content) throw new Error("Contenu introuvable");
  const ctx = await getBrandContext(brandId, ["brand", "visualIdentity", "formatTemplates", "writingIdentity", "rules"]);
  const platform = content.target_platforms[0] ?? "youtube";
  const format = content.format as "short" | "long";
  const tpl = ctx.formatTemplates[templateFormatFor(format, platform)];
  const wpm = tpl?.wordsPerMinute ?? ctx.writingIdentity?.stylometrics?.wordsPerMinute ?? DEFAULT_WPM;
  const maxShotSeconds = ctx.visualIdentity?.profile.maxShotSeconds ?? defaultMaxShotSeconds(format);
  const allowed = allowedShotTypes(ctx.brand.settings.resources);
  const target = content.brief.targetSeconds ?? defaultTargetSeconds(format);
  return { content, ctx, platform, format, wpm, maxShotSeconds, allowed, target };
}

function computeChecks(segments: VisualSegment[], p: Awaited<ReturnType<typeof planContext>>): PlanChecks {
  return { ...checkVisualPlan(segments, { allowed: p.allowed, maxShotSeconds: p.maxShotSeconds, targetSeconds: p.target }), maxShotSeconds: p.maxShotSeconds, allowed: p.allowed, wpm: p.wpm };
}

async function saveVersion(brandId: string, contentId: string, scriptId: string | null, segments: VisualSegment[], checks: PlanChecks) {
  const admin = createAdminClient();
  const { data: last } = await admin.from("visual_plans").select("version").eq("content_item_id", contentId).order("version", { ascending: false }).limit(1);
  const { error } = await admin.from("visual_plans").insert({
    brand_id: brandId,
    content_item_id: contentId,
    script_id: scriptId,
    version: (last?.[0]?.version ?? 0) + 1,
    segments: asJson(segments),
    checks: asJson(checks),
  });
  if (error) throw new Error(error.message);
}

/** Turns the current script into a shot-by-shot plan, then checks it by code. */
export async function generatePlanAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const p = await planContext(brandId, contentId);
    const script = await scriptMaterial(brandId, contentId, 100_000);
    if (!script.hasScript) throw new Error("Aucun script : écrivez-le (et idéalement finalisez-le) avant le découpage visuel.");
    const refs = await searchLibrary(brandId, `${p.content.working_title} ${p.content.brief.topic ?? ""}`, { types: ["visual", "thumbnail"], limit: 12 }).catch(() => []);
    const res = p.ctx.brand.settings.resources;
    const resources = [
      ...p.allowed.map((a) => SHOT_LABELS[a] ?? a),
      res.notes,
      `(indisponibles : ${Object.entries(RESOURCE_LABELS).filter(([k]) => !res[k as keyof typeof RESOURCE_LABELS]).map(([, l]) => l).join(", ") || "aucun"})`,
    ]
      .filter(Boolean)
      .join(", ");
    const out = await runPrompt(
      "visuals.plan",
      {
        format: p.format === "long" ? "format long" : "format court",
        platform: p.platform,
        maxShotSeconds: p.maxShotSeconds,
        script: script.blocks.map((b) => `[${b.id}] ${b.name}\nTexte : ${b.spoken}\nVisuel prévu : ${b.visual}\nÀ l'écran : ${b.onScreen}`).join("\n\n"),
        visualIdentity: `${visualIdentityToPrompt(p.ctx)}\nDébit : ${p.wpm} mots/minute.\nRègles apprises :\n${rulesToPrompt(rulesFor(p.ctx, ["visual"], p.platform, p.format))}`,
        resources,
        examples: refs.length ? refs.map((r) => `${r.itemId} : [${r.type}] ${r.title} — ${r.text.slice(0, 200)}`).join("\n") : "Aucune référence visuelle dans la bibliothèque.",
      },
      { module: "visuals", brandId },
    );
    const refIds = new Set(refs.map((r) => r.itemId));
    // Durations come from the identity's speaking rate, not from the model.
    const segments = out.output.segments.map((s) => ({
      ...s,
      durationSeconds: s.spoken.trim() ? spokenSeconds(s.spoken, p.wpm) : s.durationSeconds,
      referenceItemId: s.referenceItemId && refIds.has(s.referenceItemId) ? s.referenceItemId : null,
    }));
    await saveVersion(brandId, contentId, script.scriptId, segments, computeChecks(segments, p));
    if (p.content.status === "packaging" || p.content.status === "scripting") await updateContent(brandId, contentId, { status: "visuals" });
  }, "Plan visuel prêt.");
}

/** Saves the plan edited by hand (shot type, description, on-screen text...) as a new version. */
export async function savePlanAction(brandId: string, contentId: string, segments: VisualSegment[]): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const p = await planContext(brandId, contentId);
    const script = await scriptMaterial(brandId, contentId, 10);
    const clean = segments.map((s) => ({ ...s, durationSeconds: Number(s.durationSeconds) || spokenSeconds(s.spoken, p.wpm) }));
    await saveVersion(brandId, contentId, script.scriptId, clean, computeChecks(clean, p));
  }, "Plan enregistré (nouvelle version).");
}
