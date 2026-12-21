import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { enqueueJob } from "@/core/jobs/queue";
import type { Tables } from "@/core/db/helpers";

/**
 * Content items (Studio) and the shared read services modules use to reach
 * another tool's output (latest script, selected title...) without reading
 * its tables directly. Callers check brand access first.
 */
export const CONTENT_STATUSES = ["idea", "scripting", "packaging", "visuals", "ready", "published", "analyzed"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "Idée",
  scripting: "Script",
  packaging: "Titre et miniature",
  visuals: "Visuels",
  ready: "Prêt",
  published: "Publié",
  analyzed: "Analysé",
};

export type ContentBrief = {
  topic?: string;
  angle?: string;
  promise?: string;
  audience?: string;
  notes?: string;
  points?: string[];
  proofs?: string;
  cta?: string;
  targetSeconds?: { min: number; max: number } | null;
  opportunityEvidence?: string[];
};

export type ContentItem = Omit<Tables<"content_items">, "brief"> & { brief: ContentBrief };

export async function listContents(brandId: string): Promise<ContentItem[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("content_items").select("*").eq("brand_id", brandId).order("position").order("updated_at", { ascending: false });
  return (data ?? []) as ContentItem[];
}

export async function getContent(brandId: string, contentId: string): Promise<ContentItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(contentId)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("content_items").select("*").eq("id", contentId).eq("brand_id", brandId).maybeSingle();
  return (data as ContentItem | null) ?? null;
}

export async function createContent(
  brandId: string,
  input: { workingTitle: string; format: "long" | "short"; targetPlatforms: string[]; brief?: ContentBrief; topicOpportunityId?: string | null },
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("content_items")
    .insert({
      brand_id: brandId,
      working_title: input.workingTitle,
      format: input.format,
      target_platforms: input.targetPlatforms.length ? input.targetPlatforms : ["youtube"],
      brief: asJson(input.brief ?? {}),
      topic_opportunity_id: input.topicOpportunityId ?? null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Création du contenu : ${error?.message}`);
  await enqueueJob("content.embed", { contentId: data.id }, { brandId, dedupeKey: `content.embed:${data.id}` });
  return data.id;
}

export async function updateContent(
  brandId: string,
  contentId: string,
  patch: Partial<{ workingTitle: string; status: ContentStatus; format: "long" | "short"; targetPlatforms: string[]; brief: ContentBrief; position: number }>,
) {
  const admin = createAdminClient();
  const row: Record<string, unknown> = {};
  if (patch.workingTitle !== undefined) row.working_title = patch.workingTitle;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.format !== undefined) row.format = patch.format;
  if (patch.targetPlatforms !== undefined) row.target_platforms = patch.targetPlatforms;
  if (patch.brief !== undefined) row.brief = asJson(patch.brief);
  if (patch.position !== undefined) row.position = patch.position;
  const { error } = await admin.from("content_items").update(row as never).eq("id", contentId).eq("brand_id", brandId);
  if (error) throw new Error(error.message);
  if (patch.workingTitle !== undefined || patch.brief !== undefined) {
    await enqueueJob("content.embed", { contentId }, { brandId, dedupeKey: `content.embed:${contentId}` });
  }
}

export async function deleteContent(brandId: string, contentId: string) {
  const admin = createAdminClient();
  await admin.from("content_items").delete().eq("id", contentId).eq("brand_id", brandId);
}

export type ScriptVersion = Tables<"scripts">;

export async function listScripts(brandId: string, contentId: string): Promise<ScriptVersion[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("scripts").select("*").eq("brand_id", brandId).eq("content_item_id", contentId).order("version", { ascending: false });
  return data ?? [];
}

/** Latest script of a content (final if any, else the newest version). */
export async function getCurrentScript(brandId: string, contentId: string): Promise<ScriptVersion | null> {
  const list = await listScripts(brandId, contentId);
  return list.find((s) => s.origin === "final") ?? list[0] ?? null;
}

export async function getSelectedTitle(brandId: string, contentId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("title_candidates")
    .select("text")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId)
    .eq("kind", "title")
    .eq("selected", true)
    .order("created_at", { ascending: false })
    .limit(1);
  return data?.[0]?.text ?? null;
}

export async function getSelectedThumbnail(brandId: string, contentId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("thumbnail_concepts")
    .select("brief, sketch_svg")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId)
    .eq("selected", true)
    .limit(1);
  return data?.[0] ?? null;
}

/** Links a published platform video to a content item (for analysis). */
export async function linkPublication(brandId: string, contentId: string, videoId: string, isTrialReel = false) {
  const admin = createAdminClient();
  const { data: video } = await admin.from("videos").select("id, published_at, platform_account_id").eq("id", videoId).maybeSingle();
  if (!video) throw new Error("Vidéo introuvable");
  const { data: account } = video.platform_account_id
    ? await admin.from("platform_accounts").select("brand_id").eq("id", video.platform_account_id).maybeSingle()
    : { data: null };
  if (account?.brand_id !== brandId) throw new Error("Cette vidéo n'appartient pas à un compte de la marque.");
  await admin.from("publications").upsert(
    {
      brand_id: brandId,
      content_item_id: contentId,
      video_id: videoId,
      platform_account_id: video.platform_account_id,
      published_at: video.published_at,
      is_trial_reel: isTrialReel,
    },
    { onConflict: "content_item_id,video_id" },
  );
  await admin.from("content_items").update({ status: "published" }).eq("id", contentId).eq("brand_id", brandId).in("status", ["idea", "scripting", "packaging", "visuals", "ready"]);
}

export async function listPublications(brandId: string, contentId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("publications")
    .select("id, video_id, published_at, is_trial_reel, videos(id, title, platform, format, permalink, duration_s, thumbnail_url)")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId);
  return data ?? [];
}

/**
 * Script material other tools may read (titles, thumbnails, visuals): the
 * spoken text of the current version, its hook and its blocks.
 */
export async function scriptMaterial(brandId: string, contentId: string, maxChars = 6000) {
  const script = await getCurrentScript(brandId, contentId);
  const sections = (script?.sections ?? {}) as { blocks?: { id: string; name: string; spoken: string; visual: string; onScreen: string }[] };
  const blocks = sections.blocks ?? [];
  const text = script?.text ?? "";
  return {
    scriptId: script?.id ?? null,
    hasScript: blocks.length > 0,
    isFinal: script?.origin === "final",
    summary: text.length > maxChars ? `${text.slice(0, maxChars)}…` : text,
    hook: blocks.find((b) => b.id === "hook")?.spoken ?? blocks[0]?.spoken ?? null,
    blocks,
  };
}
