import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { embedTexts } from "@/core/embeddings/voyage";
import { toVectorLiteral } from "@/core/db/helpers";
import { enrichBatch } from "./enrich";
import { computeScoresForChannel } from "./scores";
import { computeNicheLift, computeOwnLift } from "./lift";
import { refreshTopics } from "./topics";
import { checkAlerts } from "./alerts";

function brandOf(payload: Record<string, unknown>): string {
  const id = payload.brandId;
  if (typeof id !== "string") throw new PermanentJobError("brandId manquant");
  return id;
}

const handlers: Record<string, JobHandler> = {
  "videos.enrich": async (_p, { deadline }) => {
    const res = await enrichBatch(deadline);
    if (res.remaining) return { continueAfterSeconds: 5, result: asJson(res) };
    return { result: asJson(res) };
  },
  "scores.compute": async (payload) => {
    const channelId = String(payload.channelId ?? "");
    if (!channelId) throw new PermanentJobError("channelId manquant");
    return { result: asJson(await computeScoresForChannel(channelId)) };
  },
  "niche.lift": async (payload) => ({ result: asJson(await computeNicheLift(brandOf(payload))) }),
  "own.lift": async (payload) => ({ result: asJson(await computeOwnLift(brandOf(payload))) }),
  "topics.refresh": async (payload) => {
    if (!hasEnv("VOYAGE_API_KEY")) return { result: asJson({ skipped: "VOYAGE_API_KEY absente" }) };
    return { result: asJson(await refreshTopics(brandOf(payload))) };
  },
  "alerts.check": async (payload) => ({ result: asJson(await checkAlerts(brandOf(payload))) }),
  /** Niche fingerprint of the brand (embedding of its niche description). */
  "brand.embed": async (payload, { admin }) => {
    const brandId = brandOf(payload);
    if (!hasEnv("VOYAGE_API_KEY")) return { result: asJson({ skipped: "VOYAGE_API_KEY absente" }) };
    const { data: brand } = await admin.from("brands").select("name, niche_description").eq("id", brandId).single();
    if (!brand?.niche_description.trim()) return { result: asJson({ skipped: "niche vide" }) };
    const [vector] = await embedTexts([`${brand.name}. ${brand.niche_description}`], "document");
    await admin.from("brands").update({ niche_embedding: toVectorLiteral(vector!) }).eq("id", brandId);
  },
};

export default handlers;
