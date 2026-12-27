import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError, RetryLaterError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { chunkText, type ChunkableType } from "@/core/embeddings/chunk";
import { deleteEmbeddings, upsertEmbeddings } from "@/core/embeddings/store";
import { runPrompt } from "@/core/llm/run-prompt";
import { IMPORT_JOB, importVideoJob } from "./import";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

/**
 * Indexes a library item: image description (Claude vision) for pictures,
 * passages for full-text search and their embeddings.
 */
const indexItem: JobHandler = async (payload, { admin }) => {
  const itemId = String(payload.itemId ?? "");
  const { data: item } = await admin.from("library_items").select("*").eq("id", itemId).maybeSingle();
  if (!item) throw new PermanentJobError("Référence introuvable");
  try {
    const metadata = (item.metadata ?? {}) as Record<string, unknown>;
    const fileType = typeof metadata.fileType === "string" ? metadata.fileType : null;
    let description = typeof metadata.description === "string" ? metadata.description : "";
    if (item.file_path && fileType && (IMAGE_TYPES as readonly string[]).includes(fileType) && !description && hasEnv("ANTHROPIC_API_KEY")) {
      const { data: blob, error } = await admin.storage.from("library").download(item.file_path);
      if (error || !blob) throw new Error(`Lecture du fichier : ${error?.message}`);
      const buf = Buffer.from(await blob.arrayBuffer());
      if (buf.length <= 5 * 1024 * 1024) {
        const res = await runPrompt(
          "library.describe",
          { type: item.type, title: item.title, notes: item.notes },
          {
            module: "library",
            brandId: item.brand_id,
            images: [{ kind: "base64", mediaType: fileType as (typeof IMAGE_TYPES)[number], data: buf.toString("base64") }],
          },
        );
        description = `${res.output.description}${res.output.textOnImage ? ` Texte : « ${res.output.textOnImage} ».` : ""}`;
        await admin
          .from("library_items")
          .update({ metadata: asJson({ ...metadata, description, vision: res.output }) })
          .eq("id", itemId);
      }
    }

    const text = [item.title, item.content_text, description, item.notes].filter((s) => s && s.trim()).join("\n\n");
    const passages = chunkText(text, item.type as ChunkableType);
    const { data: oldChunks } = await admin.from("library_chunks").select("id").eq("library_item_id", itemId);
    await deleteEmbeddings("library_chunk", (oldChunks ?? []).map((c) => c.id));
    await admin.from("library_chunks").delete().eq("library_item_id", itemId);
    const { data: chunks, error } = await admin
      .from("library_chunks")
      .insert(passages.map((p, i) => ({ brand_id: item.brand_id, library_item_id: itemId, position: i, text: p })))
      .select("id, text");
    if (error) throw new Error(`Enregistrement des passages : ${error.message}`);

    if (hasEnv("VOYAGE_API_KEY") && chunks?.length) {
      await upsertEmbeddings(
        chunks.map((c) => ({ entityType: "library_chunk" as const, entityId: c.id, kind: "passage" as const, text: c.text, brandId: item.brand_id })),
      );
      if (item.type === "title" || item.type === "hook" || item.type === "topic") {
        await upsertEmbeddings([
          { entityType: "library_item", entityId: itemId, kind: item.type === "topic" ? "topic" : "title", text: item.title || item.content_text, brandId: item.brand_id },
        ]);
      }
    }
    await admin.from("library_items").update({ index_status: "indexed", index_error: null }).eq("id", itemId);
    return { result: asJson({ passages: passages.length, embedded: hasEnv("VOYAGE_API_KEY") }) };
  } catch (error) {
    // Only postponed: the item stays "pending".
    if (error instanceof RetryLaterError) throw error;
    await admin
      .from("library_items")
      .update({ index_status: "error", index_error: error instanceof Error ? error.message.slice(0, 300) : String(error) })
      .eq("id", itemId);
    throw error;
  }
};

const handlers: Record<string, JobHandler> = { "library.index_item": indexItem, [IMPORT_JOB]: importVideoJob };
export default handlers;
