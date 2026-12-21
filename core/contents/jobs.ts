import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { upsertEmbeddings } from "@/core/embeddings/store";

/** Topic embedding of a content item (novelty of opportunities). */
const embedContent: JobHandler = async (payload, { admin }) => {
  if (!hasEnv("VOYAGE_API_KEY")) return { result: asJson({ skipped: "VOYAGE_API_KEY absente" }) };
  const { data: item } = await admin.from("content_items").select("id, brand_id, working_title, brief").eq("id", String(payload.contentId)).maybeSingle();
  if (!item) return;
  const brief = (item.brief ?? {}) as Record<string, unknown>;
  const text = [item.working_title, brief.topic, brief.angle].filter((x) => typeof x === "string" && x).join(". ");
  await upsertEmbeddings([{ entityType: "content_item", entityId: item.id, kind: "topic", text, brandId: item.brand_id }]);
};

const handlers: Record<string, JobHandler> = { "content.embed": embedContent };
export default handlers;
