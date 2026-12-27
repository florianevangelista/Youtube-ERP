import "server-only";
import { hasEnv } from "@/core/config/env";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { enqueueJob } from "@/core/jobs/queue";
import { RetryLaterError, type JobHandler } from "@/core/jobs/types";
import { PromptFailedError, runPrompt } from "@/core/llm/run-prompt";
import { MAX_VIDEO_SECONDS } from "@/core/llm/video-sampling";
import { upsertSourceChannel } from "@/core/platforms/accounts";
import { PlatformApiError } from "@/core/platforms/http";
import { UPLOAD_BUCKET, type UploadedFile } from "@/core/storage/uploads";
import { ingestVideos } from "@/core/videos/ingest";
import { fetchVideos, videoToItem, youtubeAdapter } from "@/platforms/youtube/adapter";
import { parseVideoId, watchUrl } from "@/platforms/youtube/video-url";
import type { VideoBreakdown } from "@/prompts/schemas";
import { breakdownItems, transcriptText } from "./breakdown";
import { createLibraryItem, deleteLibraryItem, type NewLibraryItem } from "./service";

export const IMPORT_JOB = "library.import_video";
const MAX_ATTEMPTS = 4;

const FULL_TRANSCRIPT =
  "les paroles exactes, mot pour mot et en entier, du début à la fin, dans leur langue d'origine. Un segment par idée (environ 20 à 60 secondes), avec son instant de début. Ne résume pas, ne traduis pas, ne saute rien.";
const NO_TRANSCRIPT = "laisse cette liste vide.";

async function queueImport(brandId: string, importId: string) {
  await enqueueJob(IMPORT_JOB, { importId }, { brandId, dedupeKey: `${IMPORT_JOB}:${importId}` });
}

async function videoOf(videoId: string) {
  const { data } = await createAdminClient()
    .from("videos")
    .select("id, external_id, title, description, duration_s, format, thumbnail_url, channel_id, raw, source_channels(display_name, handle)")
    .eq("id", videoId)
    .maybeSingle();
  return data;
}

/** Catalog channel of a video, without an API call when it is already known. */
async function ensureChannel(externalId: string): Promise<string> {
  const { data } = await createAdminClient().from("source_channels").select("id").eq("platform", "youtube").eq("external_id", externalId).maybeSingle();
  if (data) return data.id;
  const info = await youtubeAdapter.resolveTrackedChannel!(externalId);
  if (!info) throw new Error("Chaîne de la vidéo introuvable sur YouTube.");
  return upsertSourceChannel("youtube", info);
}

/**
 * Starts the import of a YouTube video from its link: checks it and reads its
 * public data right away (official API), the video itself is analysed by the
 * library.import_video job. Caller must have checked editor access.
 */
export async function startVideoImport(brandId: string, input: string): Promise<{ importId: string; existing: boolean }> {
  const externalId = parseVideoId(input);
  if (!externalId) throw new Error("Lien non reconnu : collez l'adresse d'une vidéo YouTube (ou d'un Short).");
  const admin = createAdminClient();

  const { data: known } = await admin.from("videos").select("id").eq("platform", "youtube").eq("external_id", externalId).maybeSingle();
  if (known) {
    const { data: done } = await admin.from("library_imports").select("id").eq("brand_id", brandId).eq("video_id", known.id).maybeSingle();
    if (done) return { importId: done.id, existing: true };
  }

  const [video] = await fetchVideos([externalId]);
  if (!video?.snippet?.channelId) throw new Error("Vidéo introuvable : elle est peut-être privée ou supprimée.");
  if ((video.snippet.liveBroadcastContent ?? "none") !== "none") throw new Error("Cette vidéo est un direct en cours ou à venir : réessayez une fois le direct terminé.");
  const channelId = await ensureChannel(video.snippet.channelId);
  const ids = await ingestVideos(channelId, "youtube", [videoToItem(video)], { sourceType: "tracked" });
  const videoId = ids.get(externalId);
  if (!videoId) throw new Error("Enregistrement de la vidéo impossible.");

  const { data: created, error } = await admin
    .from("library_imports")
    .insert({ brand_id: brandId, video_id: videoId, source_url: watchUrl(externalId) })
    .select("id")
    .single();
  if (error || !created) throw new Error(`Création de l'import : ${error?.message}`);
  await queueImport(brandId, created.id);
  return { importId: created.id, existing: false };
}

export async function retryVideoImport(brandId: string, importId: string) {
  const { data } = await createAdminClient()
    .from("library_imports")
    .update({ status: "pending", attempts: 0, error: null, updated_at: new Date().toISOString() })
    .eq("id", importId)
    .eq("brand_id", brandId)
    .select("id")
    .maybeSingle();
  if (!data) throw new Error("Import introuvable.");
  await queueImport(brandId, importId);
}

/** Removes the import and everything it filed in this brand's library. */
export async function deleteVideoImport(brandId: string, importId: string) {
  const admin = createAdminClient();
  const { data: items } = await admin.from("library_items").select("id").eq("brand_id", brandId).eq("import_id", importId);
  for (const item of items ?? []) await deleteLibraryItem(brandId, item.id);
  // The breakdown stays in the shared catalog: importing the video again costs nothing.
  await admin.from("library_imports").delete().eq("id", importId).eq("brand_id", brandId);
}

export async function listVideoImports(brandId: string, limit = 24) {
  const { data } = await createAdminClient()
    .from("library_imports")
    .select("id, status, error, created_at, videos(title, thumbnail_url, duration_s, source_channels(display_name))")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getVideoImport(brandId: string, importId: string) {
  const admin = createAdminClient();
  const { data: row } = await admin.from("library_imports").select("*").eq("id", importId).eq("brand_id", brandId).maybeSingle();
  if (!row) return null;
  const [video, { data: breakdown }, { data: items }, { data: snapshot }] = await Promise.all([
    videoOf(row.video_id),
    admin.from("video_breakdowns").select("analysis, has_transcript").eq("video_id", row.video_id).maybeSingle(),
    admin.from("library_items").select("id, type, title, metadata, file_path").eq("brand_id", brandId).eq("import_id", importId).order("created_at"),
    admin.from("video_snapshots").select("views, likes, comments, captured_at").eq("video_id", row.video_id).order("captured_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!video) return null;
  return { row, video, breakdown: (breakdown?.analysis ?? null) as VideoBreakdown | null, hasTranscript: breakdown?.has_transcript ?? false, items: items ?? [], snapshot };
}

/** Copies the public thumbnail to the brand's folder so Claude can describe it. */
async function storeThumbnail(brandId: string, url: string): Promise<UploadedFile | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !type.startsWith("image/")) return null;
    const path = `${brandId}/files/${crypto.randomUUID()}-miniature.${type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg"}`;
    const { error } = await createAdminClient().storage.from(UPLOAD_BUCKET).upload(path, await res.arrayBuffer(), { contentType: type });
    return error ? null : { path, name: "miniature", type };
  } catch {
    return null; // the import goes on without the picture
  }
}

class AnalysisUnavailable extends Error {}

/** Shared analysis of the video, from the catalog when another brand already paid for it. */
async function getBreakdown(video: NonNullable<Awaited<ReturnType<typeof videoOf>>>, brandId: string, withTranscript: boolean): Promise<VideoBreakdown> {
  const admin = createAdminClient();
  const { data: cached } = await admin.from("video_breakdowns").select("analysis").eq("video_id", video.id).maybeSingle();
  if (cached) return cached.analysis as VideoBreakdown;
  if (!hasEnv("GEMINI_API_KEY")) throw new AnalysisUnavailable("Clé Gemini absente (GEMINI_API_KEY) : le script et le style visuel n'ont pas pu être analysés.");
  if (!video.duration_s) throw new AnalysisUnavailable("Durée de la vidéo inconnue : analyse impossible.");
  if (video.duration_s > MAX_VIDEO_SECONDS) throw new AnalysisUnavailable(`Vidéo trop longue pour l'analyse (${MAX_VIDEO_SECONDS / 60} minutes maximum).`);

  const res = await runPrompt(
    "library.breakdown",
    {
      title: video.title || "(sans titre)",
      channel: video.source_channels?.display_name ?? "inconnue",
      durationS: video.duration_s,
      description: video.description.slice(0, 3000),
      transcriptInstruction: withTranscript ? FULL_TRANSCRIPT : NO_TRANSCRIPT,
    },
    { module: "library", brandId, video: { url: watchUrl(video.external_id), durationS: video.duration_s } },
  );
  const { error } = await admin.from("video_breakdowns").upsert({
    video_id: video.id,
    analysis: asJson(res.output),
    has_transcript: withTranscript,
    model: res.model,
    prompt_version: res.promptVersion,
  });
  if (error) throw new Error(`Enregistrement de l'analyse : ${error.message}`);
  const transcript = transcriptText(res.output);
  if (transcript) await admin.from("videos").update({ transcript }).eq("id", video.id);
  return res.output;
}

export const importVideoJob: JobHandler = async (payload, { admin, enqueue }) => {
  const importId = String(payload.importId ?? "");
  const withTranscript = payload.skipTranscript !== true;
  const { data: row } = await admin.from("library_imports").select("*").eq("id", importId).maybeSingle();
  if (!row) return { result: asJson({ skipped: "import supprimé" }) };
  const video = await videoOf(row.video_id);
  if (!video) return { result: asJson({ skipped: "vidéo supprimée" }) };
  const brandId = row.brand_id;
  const attempts = row.attempts + 1;
  const save = (patch: { status?: string; error?: string | null }) =>
    admin.from("library_imports").update({ attempts, updated_at: new Date().toISOString(), ...patch }).eq("id", importId);
  await save({});

  const [{ data: existing }, { data: own }] = await Promise.all([
    admin.from("library_items").select("type").eq("import_id", importId),
    admin.from("platform_accounts").select("id").eq("brand_id", brandId).eq("channel_id", video.channel_id).limit(1),
  ]);
  const filed = new Set((existing ?? []).map((i) => i.type));
  const ownVideo = (own ?? []).length > 0;
  const file = async (item: Pick<NewLibraryItem, "type" | "title" | "contentText"> & Partial<NewLibraryItem>) => {
    if (filed.has(item.type)) return;
    filed.add(item.type);
    await createLibraryItem(brandId, {
      platform: "youtube",
      sourceUrl: row.source_url,
      linkedVideoId: video.id,
      importId,
      ...item,
      metadata: { ...item.metadata, ...(ownVideo ? { ownVideo: true } : {}) },
    });
  };

  const channel = video.source_channels?.display_name ?? "chaîne inconnue";
  const publicTags = ((video.raw as { tags?: unknown } | null)?.tags ?? []) as string[];
  if (video.title) await file({ type: "title", title: video.title, contentText: "", notes: `Chaîne : ${channel}`, tags: publicTags.slice(0, 8) });
  if (video.thumbnail_url && !filed.has("thumbnail")) {
    const picture = await storeThumbnail(brandId, video.thumbnail_url);
    if (picture) await file({ type: "thumbnail", title: `Miniature : ${video.title}`, contentText: "", notes: `Chaîne : ${channel}`, file: picture });
  }

  let breakdown: VideoBreakdown;
  try {
    breakdown = await getBreakdown(video, brandId, withTranscript);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof PromptFailedError && error.status === "refused" && withTranscript) {
      // Verbatim transcript withheld by the provider: keep the rest of the analysis.
      await save({ error: "Script refusé par Gemini, nouvelle analyse sans le script." });
      return { continueAfterSeconds: 5, payload: { importId, skipTranscript: true } };
    }
    const cause = error instanceof PromptFailedError ? error.cause : error;
    const hopeless = error instanceof AnalysisUnavailable || cause instanceof PlatformApiError || attempts >= MAX_ATTEMPTS;
    if (!hopeless) {
      await save({ error: message.slice(0, 500) });
      throw error instanceof RetryLaterError ? error : new RetryLaterError(message, new Date(Date.now() + 2 * 60_000));
    }
    await save({ status: "partial", error: message.slice(0, 500) });
    await enqueue("videos.enrich", {}, { brandId: null, dedupeKey: "videos.enrich" });
    return { result: asJson({ partial: message.slice(0, 200) }) };
  }

  const drafts = breakdownItems(breakdown, { title: video.title, channel, durationS: video.duration_s, format: video.format });
  for (const draft of drafts) await file(draft);
  await save({ status: "done", error: null });
  // Title, thumbnail and hook features (Claude) now benefit from the transcript.
  await enqueue("videos.enrich", {}, { brandId: null, dedupeKey: "videos.enrich" });
  return { result: asJson({ items: [...filed] }) };
};
