import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/core/db/admin";
import { toVectorLiteral } from "@/core/db/helpers";
import { embedTexts, embeddingModel } from "./voyage";

export type EmbeddingEntity = "video" | "library_chunk" | "library_item" | "content_item" | "title_candidate" | "brand" | "topic_cluster" | "identity";
export type EmbeddingKind = "title" | "topic" | "passage" | "thumbnail" | "niche";

export type EmbeddingInput = {
  entityType: EmbeddingEntity;
  entityId: string;
  kind: EmbeddingKind;
  text: string;
  brandId: string | null;
};

export function contentHash(text: string, model: string): string {
  return createHash("sha256").update(`${model}\n${text}`).digest("hex").slice(0, 32);
}

/**
 * Computes and stores embeddings; entries whose text and model did not change
 * are skipped (no paid call).
 */
export async function upsertEmbeddings(inputs: EmbeddingInput[]): Promise<{ computed: number; skipped: number }> {
  if (inputs.length === 0) return { computed: 0, skipped: 0 };
  const admin = createAdminClient();
  const model = embeddingModel();
  const withHash = inputs.map((i) => ({ ...i, hash: contentHash(i.text, model) }));

  const ids = [...new Set(withHash.map((i) => i.entityId))];
  const existing = new Map<string, string | null>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin
      .from("embeddings")
      .select("entity_type, entity_id, kind, content_hash")
      .in("entity_id", ids.slice(i, i + 200));
    for (const row of data ?? []) existing.set(`${row.entity_type}:${row.entity_id}:${row.kind}`, row.content_hash);
  }
  const todo = withHash.filter((i) => existing.get(`${i.entityType}:${i.entityId}:${i.kind}`) !== i.hash);
  if (todo.length === 0) return { computed: 0, skipped: inputs.length };

  const vectors = await embedTexts(todo.map((t) => t.text), "document");
  const rows = todo.map((t, idx) => ({
    brand_id: t.brandId,
    entity_type: t.entityType,
    entity_id: t.entityId,
    kind: t.kind,
    vector: toVectorLiteral(vectors[idx]!),
    model,
    content_hash: t.hash,
  }));
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await admin
      .from("embeddings")
      .upsert(rows.slice(i, i + 100), { onConflict: "entity_type,entity_id,kind" });
    if (error) throw new Error(`Enregistrement des embeddings : ${error.message}`);
  }
  return { computed: todo.length, skipped: inputs.length - todo.length };
}

export async function deleteEmbeddings(entityType: EmbeddingEntity, entityIds: string[]) {
  if (entityIds.length === 0) return;
  const admin = createAdminClient();
  await admin.from("embeddings").delete().eq("entity_type", entityType).in("entity_id", entityIds);
}
