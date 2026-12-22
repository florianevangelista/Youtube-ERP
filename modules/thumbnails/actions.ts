"use server";

import { randomUUID } from "node:crypto";
import { requireBrandAccess } from "@/core/auth/session";
import { getBrandContext, rulesFor, rulesToPrompt, visualIdentityToPrompt } from "@/core/brand-context";
import { RESOURCE_LABELS } from "@/core/brands/settings";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { getContent, getSelectedTitle, scriptMaterial } from "@/core/contents/service";
import { nicheVideos, ownVideos } from "@/core/engine/queries";
import { libraryExamples } from "@/core/library/service";
import { uploadedFileFromForm } from "@/core/storage/uploads";
import { runPrompt } from "@/core/llm/run-prompt";
import { checkThumbnailConcept } from "@/core/analytics/thumbnail-checks";
import { traitLabel } from "@/core/analytics/traits";
import { formatEffect } from "@/core/analytics/blending";
import { safeAction, type ActionResult } from "@/lib/action";
import { conceptSketchSvg } from "./sketch";

/** Three thumbnail concepts built on the niche's winning traits and the visual identity. */
export async function generateConceptsAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const content = await getContent(brandId, contentId);
    if (!content) throw new Error("Contenu introuvable");
    const ctx = await getBrandContext(brandId, ["brand", "visualIdentity", "rules", "nicheTraits", "winners"]);
    const platform = content.target_platforms[0] ?? "youtube";
    const vertical = content.format === "short";
    const [title, script, niche, own] = await Promise.all([
      getSelectedTitle(brandId, contentId),
      scriptMaterial(brandId, contentId, 3000),
      nicheVideos(brandId, { format: content.format, minScore: 3, sinceDays: 180, limit: 12, withFeatures: true }),
      ownVideos(brandId, { limit: 6 }),
    ]);
    const traits = ctx.nicheTraits
      .filter((t) => t.scope === "thumbnail" && t.traitKey)
      .slice(0, 12)
      .map((t) => `- ${traitLabel(t.traitKey!)} : ${formatEffect(t.blendedEffect)} (confiance ${t.confidence}, ${t.status === "confirmed" ? "confirmé" : "hypothèse"})`)
      .join("\n");
    const nicheDescriptions = niche
      .map((v) => {
        const desc = (v.features as { thumbnail?: { description?: string } } | null | undefined)?.thumbnail?.description;
        return `- « ${v.title} » (${v.score?.score.toFixed(1)}×) : ${desc ?? "description indisponible"}`;
      })
      .join("\n");
    const res = ctx.brand.settings.resources;
    const resources = [
      ...Object.entries(RESOURCE_LABELS)
        .filter(([k]) => res[k as keyof typeof RESOURCE_LABELS])
        .map(([, label]) => label),
      res.notes,
    ]
      .filter(Boolean)
      .join(", ");
    const out = await runPrompt(
      "thumbnails.concepts",
      {
        title: title ?? content.working_title,
        platform,
        scriptSummary: [content.brief.promise ? `Promesse : ${content.brief.promise}` : "", script.summary || content.brief.topic || ""].filter(Boolean).join("\n"),
        nicheTraits: traits || "Pas encore de traits calculés pour la niche (il faut des vidéos suivies et un calcul hebdomadaire).",
        examples: [
          nicheDescriptions || "Aucune miniature de niche à 3× ou plus.",
          `Références de la bibliothèque :\n${await libraryExamples(brandId, content.working_title, ["thumbnail"], 5)}`,
          own.length ? `Miniatures récentes de la marque (à ne pas répéter) : ${own.map((v) => `« ${v.title} »`).join(", ")}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        visualIdentity: visualIdentityToPrompt(ctx),
        resources: resources || "non renseignées",
        rules: rulesToPrompt(rulesFor(ctx, ["thumbnail"], platform, content.format)),
      },
      { module: "thumbnails", brandId },
    );
    const palette = ctx.visualIdentity?.profile.palette.map((p) => p.hex) ?? [];
    const batchId = randomUUID();
    const rows = out.output.concepts.slice(0, 3).map((c, i) => ({
      brand_id: brandId,
      content_item_id: contentId,
      batch_id: batchId,
      brief: asJson(c),
      sketch_svg: conceptSketchSvg(c, vertical),
      checks: asJson(checkThumbnailConcept({ text: c.text, title: title ?? content.working_title, colors: c.colors.map((x) => x.hex), palette })),
      ab_variant: String.fromCharCode(65 + i),
    }));
    const { error } = await createAdminClient().from("thumbnail_concepts").insert(rows);
    if (error) throw new Error(error.message);
  }, "3 concepts de miniature proposés.");
}

export async function selectConceptAction(brandId: string, contentId: string, conceptId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const admin = createAdminClient();
    await admin.from("thumbnail_concepts").update({ selected: false }).eq("brand_id", brandId).eq("content_item_id", contentId);
    await admin.from("thumbnail_concepts").update({ selected: true }).eq("id", conceptId).eq("brand_id", brandId);
  }, "Concept retenu.");
}

/** Uploads the finished thumbnail image for a concept (kept for the A/B test record). */
export async function uploadThumbnailAction(brandId: string, conceptId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const file = await uploadedFileFromForm(brandId, "thumbnail", formData);
    if (!file) throw new Error("Choisissez une image et attendez la fin de l'envoi.");
    const admin = createAdminClient();
    const { data: concept } = await admin
      .from("thumbnail_concepts")
      .select("image_path")
      .eq("id", conceptId)
      .eq("brand_id", brandId)
      .maybeSingle();
    if (!concept) throw new Error("Concept introuvable.");
    const { error } = await admin.from("thumbnail_concepts").update({ image_path: file.path }).eq("id", conceptId).eq("brand_id", brandId);
    if (error) throw new Error(error.message);
    // Replace the previous image rather than keeping orphans in Storage.
    if (concept.image_path && concept.image_path !== file.path) await admin.storage.from("library").remove([concept.image_path]);
  }, "Image enregistrée.");
}
