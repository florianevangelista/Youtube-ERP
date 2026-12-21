import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { computeStylometrics, type ReferenceText } from "@/core/analytics/stylometrics";
import { runPrompt, type PromptImage } from "@/core/llm/run-prompt";
import { invalidateBrandContext, getBrandContext } from "@/core/brand-context";
import { defaultTemplate, type TemplateBlock, type TemplateFormat } from "./format-templates";
import type { WritingProfile } from "@/prompts/schemas";

async function nextVersion(brandId: string, kind: "writing" | "visual"): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin.from("identities").select("version").eq("brand_id", brandId).eq("kind", kind).order("version", { ascending: false }).limit(1);
  return (data?.[0]?.version ?? 0) + 1;
}

/**
 * Builds a draft writing identity from library scripts: measured
 * stylometrics (code) + qualitative profile (Claude). Never active until
 * validated by the user.
 */
export async function generateWritingIdentity(brandId: string, itemIds: string[]) {
  const admin = createAdminClient();
  const { data: items } = await admin
    .from("library_items")
    .select("id, title, content_text, type, metadata")
    .eq("brand_id", brandId)
    .in("id", itemIds);
  const texts = (items ?? []).filter((i) => i.content_text.trim().length > 0);
  if (texts.length === 0) throw new Error("Sélectionnez au moins un script avec du texte.");
  const refs: ReferenceText[] = texts.map((t) => {
    const meta = (t.metadata ?? {}) as Record<string, unknown>;
    return {
      text: t.content_text,
      format: meta.format === "long" || meta.format === "short" ? meta.format : null,
      durationS: typeof meta.durationS === "number" ? meta.durationS : null,
    };
  });
  const stylometrics = computeStylometrics(refs);
  const ctx = await getBrandContext(brandId);
  const corpus = texts.map((t, i) => `### Script ${i + 1} : ${t.title}\n${t.content_text.slice(0, 6000)}`).join("\n\n").slice(0, 60_000);
  const res = await runPrompt(
    "identity.writing",
    { brandName: ctx.brand.name, niche: ctx.brand.nicheDescription || "(non renseignée)", stylometrics, corpus },
    { module: "identities", brandId },
  );
  const version = await nextVersion(brandId, "writing");
  const { data, error } = await admin
    .from("identities")
    .insert({
      brand_id: brandId,
      kind: "writing",
      version,
      status: "draft",
      origin: "generated",
      profile: asJson(res.output),
      stylometrics: asJson(stylometrics),
      source_item_ids: texts.map((t) => t.id),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function generateVisualIdentity(brandId: string, itemIds: string[], signedUrls: Map<string, string>) {
  const admin = createAdminClient();
  const { data: items } = await admin.from("library_items").select("id, title, notes, metadata, file_path").eq("brand_id", brandId).in("id", itemIds);
  const images: PromptImage[] = [];
  const descriptions: string[] = [];
  for (const it of items ?? []) {
    const url = signedUrls.get(it.id);
    if (url && images.length < 12) images.push({ kind: "url", url });
    const meta = (it.metadata ?? {}) as Record<string, unknown>;
    descriptions.push(`- ${it.title}${typeof meta.description === "string" ? ` : ${meta.description}` : ""}${it.notes ? ` (${it.notes})` : ""}`);
  }
  if (images.length === 0 && descriptions.length === 0) throw new Error("Sélectionnez au moins une image ou un visuel.");
  const ctx = await getBrandContext(brandId);
  const res = await runPrompt(
    "identity.visual",
    { brandName: ctx.brand.name, niche: ctx.brand.nicheDescription || "(non renseignée)", descriptions: descriptions.join("\n") },
    { module: "identities", brandId, images },
  );
  const version = await nextVersion(brandId, "visual");
  const { data, error } = await admin
    .from("identities")
    .insert({ brand_id: brandId, kind: "visual", version, status: "draft", origin: "generated", profile: asJson(res.output), source_item_ids: itemIds })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/** Validates a version: it becomes the single active one of its kind. */
export async function activateIdentity(brandId: string, identityId: string) {
  const admin = createAdminClient();
  const { data: identity } = await admin.from("identities").select("kind").eq("id", identityId).eq("brand_id", brandId).single();
  if (!identity) throw new Error("Version introuvable");
  await admin.from("identities").update({ active: false, status: "archived" }).eq("brand_id", brandId).eq("kind", identity.kind).eq("active", true);
  const { error } = await admin
    .from("identities")
    .update({ active: true, status: "active", approved_at: new Date().toISOString() })
    .eq("id", identityId);
  if (error) throw new Error(error.message);
  invalidateBrandContext(brandId);
}

export async function rejectIdentity(brandId: string, identityId: string) {
  const admin = createAdminClient();
  await admin.from("identities").update({ status: "rejected" }).eq("id", identityId).eq("brand_id", brandId).eq("active", false);
}

/** Saves a manually edited profile as a new draft version. */
export async function saveEditedIdentity(brandId: string, kind: "writing" | "visual", profile: unknown, changeSummary: string) {
  const admin = createAdminClient();
  const version = await nextVersion(brandId, kind);
  const { data: prev } = await admin.from("identities").select("stylometrics").eq("brand_id", brandId).eq("kind", kind).eq("active", true).maybeSingle();
  const { data, error } = await admin
    .from("identities")
    .insert({
      brand_id: brandId,
      kind,
      version,
      status: "draft",
      origin: "edited",
      profile: asJson(profile),
      stylometrics: prev?.stylometrics ?? null,
      change_summary: changeSummary,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/** Proposed revision from the gaps between generated and final scripts. */
export async function proposeWritingRevision(brandId: string, diffSummaries: string[]) {
  const ctx = await getBrandContext(brandId);
  if (!ctx.writingIdentity) throw new Error("Aucune identité d'écriture active à réviser.");
  const res = await runPrompt(
    "identity.writing.revise",
    { profile: ctx.writingIdentity.profile, edits: diffSummaries.join("\n\n") },
    { module: "identities", brandId },
  );
  const admin = createAdminClient();
  const version = await nextVersion(brandId, "writing");
  const { data, error } = await admin
    .from("identities")
    .insert({
      brand_id: brandId,
      kind: "writing",
      version,
      status: "draft",
      origin: "proposed",
      profile: asJson(res.output.profile satisfies WritingProfile),
      stylometrics: asJson(ctx.writingIdentity.stylometrics),
      change_summary: res.output.changeSummary,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function saveFormatTemplate(brandId: string, format: TemplateFormat, name: string, blocks: TemplateBlock[], wordsPerMinute: number | null) {
  const admin = createAdminClient();
  const { data: existing } = await admin.from("format_templates").select("id").eq("brand_id", brandId).eq("format", format).eq("is_default", true).maybeSingle();
  if (existing) {
    await admin.from("format_templates").update({ name, blocks: asJson(blocks), words_per_minute: wordsPerMinute }).eq("id", existing.id);
  } else {
    await admin.from("format_templates").insert({ brand_id: brandId, format, name, blocks: asJson(blocks), words_per_minute: wordsPerMinute, is_default: true });
  }
  invalidateBrandContext(brandId);
}

export async function resetFormatTemplate(brandId: string, format: TemplateFormat) {
  const d = defaultTemplate(format);
  await saveFormatTemplate(brandId, format, d.name, d.blocks, null);
}
