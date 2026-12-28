"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { addTrackedSource, removeTrackedSource, setTrackedActive } from "@/core/sources/service";
import { enqueueJob } from "@/core/jobs/queue";
import { getBrandContext, rulesFor, rulesToPrompt, writingIdentityToPrompt } from "@/core/brand-context";
import { platformKnowledgeFor } from "@/core/brand-context/platform-knowledge";
import { runPrompt } from "@/core/llm/run-prompt";
import { createContent } from "@/core/contents/service";
import { searchChannels } from "@/platforms/youtube/adapter";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";
import type { Platform } from "@/core/platforms/types";

export async function addSourceAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const platform = String(formData.get("platform") ?? "youtube") as Platform;
    const input = String(formData.get("input") ?? "").trim();
    if (!input) throw new FieldError("input", "Indiquez une URL ou un @nom.");
    await addTrackedSource(brandId, platform, input);
  }, "Compte ajouté. La collecte démarre (une seule fois par chaîne, même si plusieurs marques la suivent).");
}

export async function toggleSourceAction(brandId: string, id: string, active: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await setTrackedActive(brandId, id, active);
  });
}

export async function removeSourceAction(brandId: string, id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await removeTrackedSource(brandId, id);
  }, "Compte retiré du suivi.");
}

export async function discoverAction(brandId: string, query: string): Promise<ActionResult<{ externalId: string; handle: string | null; displayName: string | null; followerCount: number | null; avatarUrl: string | null }[]>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    if (!query.trim()) throw new Error("Saisissez une recherche.");
    const list = await searchChannels(query);
    return list.map((c) => ({ externalId: c.externalId, handle: c.handle, displayName: c.displayName, followerCount: c.followerCount, avatarUrl: c.avatarUrl }));
  });
}

export async function addDiscoveredAction(brandId: string, externalId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await addTrackedSource(brandId, "youtube", externalId, "discovered");
  }, "Chaîne ajoutée au suivi.");
}

export async function refreshTopicsAction(brandId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await enqueueJob("niche.lift", { brandId }, { brandId, dedupeKey: `niche.lift:${brandId}:manual` });
    await enqueueJob("topics.refresh", { brandId }, { brandId, dedupeKey: `topics.refresh:${brandId}:manual` });
  }, "Recalcul demandé : les opportunités seront à jour dans quelques minutes.");
}

export async function setOpportunityStatusAction(brandId: string, id: string, status: "open" | "ignored"): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await createAdminClient().from("topic_opportunities").update({ status }).eq("id", id).eq("brand_id", brandId);
  });
}

async function loadOpportunity(brandId: string, id: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("topic_opportunities")
    .select("id, platform, score, evidence_video_ids, common_traits, suggested_formats, suggested_angle, cluster_id, topic_clusters(label)")
    .eq("id", id)
    .eq("brand_id", brandId)
    .single();
  if (!data) throw new Error("Opportunité introuvable");
  const { data: videos } = data.evidence_video_ids.length
    ? await admin.from("videos").select("id, title").in("id", data.evidence_video_ids)
    : { data: [] as { id: string; title: string }[] };
  return { ...data, label: (data.topic_clusters as unknown as { label: string } | null)?.label ?? "", videos: videos ?? [] };
}

export async function generateAngleAction(brandId: string, id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const opp = await loadOpportunity(brandId, id);
    const ctx = await getBrandContext(brandId, ["brand", "writingIdentity", "rules"]);
    const res = await runPrompt(
      "topics.angle",
      {
        brandName: ctx.brand.name,
        niche: ctx.brand.nicheDescription || "(non renseignée)",
        platform: opp.platform,
        platformKnowledge: platformKnowledgeFor([opp.platform as Platform]),
        label: opp.label || opp.videos[0]?.title || "sujet",
        evidence: opp.videos.map((v) => `- ${v.title}`).join("\n"),
        commonTraits: opp.common_traits ?? [],
        writingIdentity: writingIdentityToPrompt(ctx),
        rules: rulesToPrompt(rulesFor(ctx, ["topic", "title", "hook"], opp.platform)),
      },
      { module: "watch", brandId },
    );
    await createAdminClient().from("topic_opportunities").update({ suggested_angle: asJson(res.output) }).eq("id", id);
  }, "Angle proposé.");
}

export async function createContentFromOpportunityAction(brandId: string, id: string, format: "long" | "short"): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const opp = await loadOpportunity(brandId, id);
    const angle = (opp.suggested_angle ?? null) as { angle?: string; promise?: string } | null;
    const contentId = await createContent(brandId, {
      workingTitle: angle?.promise || opp.label || opp.videos[0]?.title || "Nouveau contenu",
      format,
      targetPlatforms: [opp.platform],
      topicOpportunityId: id,
      brief: { topic: opp.label, angle: angle?.angle ?? "", opportunityEvidence: opp.videos.map((v) => v.title) },
    });
    await createAdminClient().from("topic_opportunities").update({ status: "used" }).eq("id", id);
    return contentId;
  }, "Contenu créé dans le Studio.");
}
