import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { runPrompt } from "@/core/llm/run-prompt";
import { upsertEmbeddings, type EmbeddingInput } from "@/core/embeddings/store";
import type { VideoFeatures } from "@/prompts/schemas";

/** Topic text embedded for clustering (from the feature sheet when available). */
export function topicText(title: string, description: string, f: VideoFeatures | null): string {
  if (f) return [f.topic, f.angle, f.promise, f.summary].filter(Boolean).join(". ");
  return [title, description.slice(0, 400)].join("\n");
}

/**
 * Enriches catalog videos once (shared between brands): feature sheet
 * (Claude, with the thumbnail) and title/topic/thumbnail embeddings.
 * Returns the number processed and whether videos remain.
 */
export async function enrichBatch(deadline: number, batch = 8): Promise<{ processed: number; remaining: boolean; skipped?: string }> {
  const llm = hasEnv("ANTHROPIC_API_KEY");
  const emb = hasEnv("VOYAGE_API_KEY");
  if (!llm && !emb) return { processed: 0, remaining: false, skipped: "ANTHROPIC_API_KEY et VOYAGE_API_KEY absentes" };
  const admin = createAdminClient();
  let processed = 0;
  while (Date.now() < deadline - 20_000) {
    const { data: videos } = await admin
      .from("videos")
      .select("id, title, description, thumbnail_url, format, platform, duration_s, transcript")
      .is("enriched_at", null)
      .order("first_seen_at", { ascending: false })
      .limit(batch);
    if (!videos || videos.length === 0) return { processed, remaining: false };
    const { data: known } = await admin
      .from("video_features")
      .select("video_id, features")
      .in("video_id", videos.map((v) => v.id))
      .order("created_at");
    const knownFeatures = new Map((known ?? []).map((k) => [k.video_id, k.features as unknown as VideoFeatures]));
    // One embeddings call per batch: providers limit the calls per minute.
    const inputs: EmbeddingInput[] = [];
    const ready: string[] = [];
    let outOfTime = false;
    for (const v of videos) {
      if (Date.now() >= deadline - 20_000) {
        outOfTime = true;
        break;
      }
      // Already analysed when a previous run stopped before the embeddings.
      let features: VideoFeatures | null = knownFeatures.get(v.id) ?? null;
      if (llm && !features) {
        try {
          const res = await runPrompt(
            "video.features",
            {
              platform: v.platform,
              format: v.format,
              title: v.title || "(sans titre)",
              description: v.description.slice(0, 1500),
              durationS: v.duration_s ?? "inconnue",
              transcript: v.transcript ? v.transcript.slice(0, 3000) : "",
            },
            { module: "engine", images: v.thumbnail_url ? [{ kind: "url", url: v.thumbnail_url }] : [] },
          );
          features = res.output;
          await admin
            .from("video_features")
            .upsert({ video_id: v.id, features: asJson(features), model: res.model, prompt_version: res.promptVersion }, { onConflict: "video_id,prompt_version" });
        } catch (error) {
          // One bad video must not block the queue: mark it and move on.
          console.error(`video.features ${v.id}`, error);
          await admin.from("videos").update({ enriched_at: new Date().toISOString() }).eq("id", v.id);
          continue;
        }
      }
      if (emb) {
        inputs.push(
          { entityType: "video", entityId: v.id, kind: "title", text: v.title || "(sans titre)", brandId: null },
          { entityType: "video", entityId: v.id, kind: "topic", text: topicText(v.title, v.description, features), brandId: null },
        );
        if (features?.thumbnail.description) {
          inputs.push({ entityType: "video", entityId: v.id, kind: "thumbnail", text: features.thumbnail.description, brandId: null });
        }
      }
      ready.push(v.id);
    }
    await upsertEmbeddings(inputs);
    // Without Claude, keep the videos for a later full enrichment.
    if (llm && ready.length) await admin.from("videos").update({ enriched_at: new Date().toISOString() }).in("id", ready);
    processed += ready.length;
    if (outOfTime) return { processed, remaining: true };
    if (!llm) return { processed, remaining: false };
  }
  return { processed, remaining: true };
}
