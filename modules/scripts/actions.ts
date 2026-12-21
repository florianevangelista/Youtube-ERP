"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { createContent, getContent, updateContent } from "@/core/contents/service";
import { createLibraryItem } from "@/core/library/service";
import { enqueueJob } from "@/core/jobs/queue";
import { runPrompt } from "@/core/llm/run-prompt";
import { safeAction, type ActionResult } from "@/lib/action";
import type { ScriptBlock, ScriptDraft } from "@/prompts/schemas";
import { runChecks, scriptToPrompt, scriptVars, spokenText, type ScriptSections } from "./context";

async function loadContent(brandId: string, contentId: string) {
  const content = await getContent(brandId, contentId);
  if (!content) throw new Error("Contenu introuvable");
  return content;
}

async function loadScript(brandId: string, scriptId: string) {
  const { data } = await createAdminClient().from("scripts").select("*").eq("id", scriptId).eq("brand_id", brandId).maybeSingle();
  if (!data) throw new Error("Version de script introuvable");
  return { ...data, sections: (data.sections ?? {}) as ScriptSections };
}

async function nextVersion(contentId: string): Promise<number> {
  const { data } = await createAdminClient().from("scripts").select("version").eq("content_item_id", contentId).order("version", { ascending: false }).limit(1);
  return (data?.[0]?.version ?? 0) + 1;
}

async function insertVersion(
  brandId: string,
  contentId: string,
  origin: "generated" | "edited" | "final",
  sections: ScriptSections,
  meta: { model?: string | null; promptVersion?: number | null; critique?: unknown } = {},
): Promise<string> {
  const { data, error } = await createAdminClient()
    .from("scripts")
    .insert({
      brand_id: brandId,
      content_item_id: contentId,
      version: await nextVersion(contentId),
      origin,
      text: spokenText(sections.blocks ?? []),
      sections: asJson(sections),
      critique: meta.critique ? asJson(meta.critique) : null,
      model: meta.model ?? null,
      prompt_version: meta.promptVersion ?? null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Enregistrement du script : ${error?.message}`);
  return data.id;
}

/** Step 0: preparation (assumptions, questions, points, lock-in method). */
export async function prepareAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const content = await loadContent(brandId, contentId);
    const s = await scriptVars(brandId, content);
    const res = await runPrompt("script.prepare", s.vars, { module: "scripts", brandId });
    await insertVersion(brandId, contentId, "generated", { stage: "prep", prep: res.output, platform: s.platform, format: s.format }, { model: res.model, promptVersion: res.promptVersion });
    if (content.status === "idea") await updateContent(brandId, contentId, { status: "scripting" });
  }, "Préparation prête : relisez-la et répondez aux questions avant l'écriture.");
}

export async function savePrepNotesAction(brandId: string, scriptId: string, notes: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    await createAdminClient().from("scripts").update({ sections: asJson({ ...script.sections, prepNotes: notes }) }).eq("id", scriptId);
  }, "Réponses enregistrées.");
}

function finishDraft(out: ScriptDraft, s: Awaited<ReturnType<typeof scriptVars>>, stage: ScriptSections["stage"], prep: unknown, prepNotes?: string): ScriptSections {
  return {
    stage,
    prep,
    prepNotes,
    blocks: out.blocks,
    hookVariants: out.hookVariants,
    placeholders: out.placeholders,
    checks: runChecks(out.blocks, s.format, s.ctx, s.target, s.wpm),
    platform: s.platform,
    format: s.format,
  };
}

/** Writes the full script from the validated preparation. */
export async function writeAction(brandId: string, contentId: string, prepScriptId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const content = await loadContent(brandId, contentId);
    const prepRow = await loadScript(brandId, prepScriptId);
    const s = await scriptVars(brandId, content);
    const prep = { preparation: prepRow.sections.prep, userAnswers: prepRow.sections.prepNotes || "(aucune)" };
    const res = await runPrompt("script.write", { ...s.vars, prep }, { module: "scripts", brandId });
    await insertVersion(brandId, contentId, "generated", finishDraft(res.output, s, "draft", prepRow.sections.prep, prepRow.sections.prepNotes), { model: res.model, promptVersion: res.promptVersion });
  }, "Script écrit. Lancez la critique pour le vérifier.");
}

export async function critiqueAction(brandId: string, scriptId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const content = await loadContent(brandId, script.content_item_id);
    const s = await scriptVars(brandId, content, { platform: script.sections.platform, format: script.sections.format as "short" | "long" | undefined });
    const res = await runPrompt(
      "script.critique",
      { ...s.vars, prep: script.sections.prep ?? "(non disponible)", script: scriptToPrompt(script.sections.blocks ?? []), checks: script.sections.checks ?? {} },
      { module: "scripts", brandId },
    );
    await createAdminClient().from("scripts").update({ critique: asJson(res.output) }).eq("id", scriptId);
  }, "Critique terminée.");
}

export async function rewriteAction(brandId: string, scriptId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    if (!script.critique) throw new Error("Lancez d'abord la critique.");
    const content = await loadContent(brandId, script.content_item_id);
    const s = await scriptVars(brandId, content, { platform: script.sections.platform, format: script.sections.format as "short" | "long" | undefined });
    const res = await runPrompt(
      "script.rewrite",
      { ...s.vars, critique: script.critique, script: scriptToPrompt(script.sections.blocks ?? []), prep: script.sections.prep ?? "(non disponible)" },
      { module: "scripts", brandId },
    );
    await insertVersion(brandId, script.content_item_id, "generated", finishDraft(res.output, s, "rewritten", script.sections.prep, script.sections.prepNotes), { model: res.model, promptVersion: res.promptVersion });
  }, "Script réécrit à partir de la critique.");
}

export async function regenerateBlockAction(brandId: string, scriptId: string, blockId: string, instruction: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const content = await loadContent(brandId, script.content_item_id);
    const s = await scriptVars(brandId, content, { platform: script.sections.platform, format: script.sections.format as "short" | "long" | undefined });
    const blocks = script.sections.blocks ?? [];
    const res = await runPrompt(
      "script.block",
      { ...s.vars, script: scriptToPrompt(blocks), blockId, instruction: instruction || "Améliore ce bloc." },
      { module: "scripts", brandId },
    );
    const next = blocks.map((b) => (b.id === blockId ? { ...res.output.block, id: blockId } : b));
    await insertVersion(brandId, script.content_item_id, "generated", { ...script.sections, stage: "draft", blocks: next, checks: runChecks(next, s.format, s.ctx, s.target, s.wpm) }, { model: res.model, promptVersion: res.promptVersion });
  }, "Bloc régénéré (nouvelle version).");
}

export async function useHookVariantAction(brandId: string, scriptId: string, index: number): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const v = script.sections.hookVariants?.[index];
    if (!v) throw new Error("Variante introuvable");
    const content = await loadContent(brandId, script.content_item_id);
    const s = await scriptVars(brandId, content, { platform: script.sections.platform, format: script.sections.format as "short" | "long" | undefined });
    const blocks = (script.sections.blocks ?? []).map((b) =>
      b.id === "hook" ? { ...b, spoken: v.hook } : b.id === "lock_in" ? { ...b, spoken: v.lockIn, technique: v.method } : b,
    );
    await insertVersion(brandId, script.content_item_id, "edited", { ...script.sections, stage: "edited", blocks, checks: runChecks(blocks, s.format, s.ctx, s.target, s.wpm) });
  }, "Variante d'accroche appliquée.");
}

/** Saves manual edits as a new version (checks recomputed by code). */
export async function saveEditAction(brandId: string, scriptId: string, blocks: ScriptBlock[]): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const content = await loadContent(brandId, script.content_item_id);
    const s = await scriptVars(brandId, content, { platform: script.sections.platform, format: script.sections.format as "short" | "long" | undefined });
    await insertVersion(brandId, script.content_item_id, "edited", { ...script.sections, stage: "edited", blocks, checks: runChecks(blocks, s.format, s.ctx, s.target, s.wpm) });
  }, "Modifications enregistrées (nouvelle version).");
}

/** Final version: the gap with the last generated version feeds the identity. */
export async function finalizeAction(brandId: string, scriptId: string, addToLibrary: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const finalId = await insertVersion(brandId, script.content_item_id, "final", { ...script.sections, stage: "final" });
    const { data: generated } = await createAdminClient()
      .from("scripts")
      .select("id")
      .eq("content_item_id", script.content_item_id)
      .eq("origin", "generated")
      .neq("sections->>stage", "prep")
      .order("version", { ascending: false })
      .limit(1);
    if (generated?.[0]) {
      await enqueueJob("scripts.editdiff", { generatedId: generated[0].id, finalId }, { brandId, dedupeKey: `scripts.editdiff:${finalId}` });
    }
    const content = await loadContent(brandId, script.content_item_id);
    if (content.status === "scripting" || content.status === "idea") await updateContent(brandId, content.id, { status: "packaging" });
    if (addToLibrary) {
      await createLibraryItem(brandId, {
        type: "script",
        platform: script.sections.platform ?? null,
        title: content.working_title,
        contentText: spokenText(script.sections.blocks ?? []),
        metadata: { format: content.format, contentId: content.id },
      });
    }
  }, "Version finale enregistrée.");
}

/** Shortens the script, or adapts it to another platform as a new content. */
export async function transformAction(brandId: string, scriptId: string, mode: "shorten" | "adapt", targetPlatform: string, targetFormat: "short" | "long"): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const script = await loadScript(brandId, scriptId);
    const content = await loadContent(brandId, script.content_item_id);
    const platform = mode === "shorten" ? (script.sections.platform ?? content.target_platforms[0] ?? "youtube") : targetPlatform;
    const format = mode === "shorten" ? (content.format as "short" | "long") : targetFormat;
    const s = await scriptVars(brandId, content, { platform, format });
    const res = await runPrompt(
      "script.transform",
      {
        ...s.vars,
        instruction: mode === "shorten" ? "Raccourcis le script d'environ 25 % en gardant les points les plus forts." : `Adapte ce script pour ${platform} en ${format === "long" ? "format long" : "format court"}.`,
        targetPlatform: platform,
        targetFormat: format === "long" ? "format long" : "format court",
        script: scriptToPrompt(script.sections.blocks ?? []),
      },
      { module: "scripts", brandId },
    );
    let targetContent = content.id;
    if (mode === "adapt") {
      targetContent = await createContent(brandId, {
        workingTitle: `${content.working_title} (${platform})`,
        format,
        targetPlatforms: [platform],
        brief: { ...content.brief, notes: `Adapté depuis « ${content.working_title} ».` },
      });
      await updateContent(brandId, targetContent, { status: "scripting" });
    }
    await insertVersion(brandId, targetContent, "generated", finishDraft(res.output, s, "transformed", script.sections.prep), { model: res.model, promptVersion: res.promptVersion });
    return targetContent;
  }, mode === "shorten" ? "Version raccourcie créée." : "Contenu adapté créé dans le Studio.");
}
