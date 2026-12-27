import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson, toVectorLiteral } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { embedQuery } from "@/core/embeddings/voyage";
import { deleteEmbeddings } from "@/core/embeddings/store";
import { enqueueJob } from "@/core/jobs/queue";
import { invalidateBrandContext } from "@/core/brand-context";
import type { UploadedFile } from "@/core/storage/uploads";
import { LIBRARY_TYPES, LIBRARY_TYPE_LABELS, type LibraryType } from "./types";

export { LIBRARY_TYPES, LIBRARY_TYPE_LABELS, type LibraryType };

export type NewLibraryItem = {
  type: LibraryType;
  platform: string | null;
  title: string;
  contentText: string;
  sourceUrl?: string | null;
  tags?: string[];
  notes?: string;
  isWinner?: boolean;
  linkedVideoId?: string | null;
  /** Video import that produced this item (core/library/import). */
  importId?: string | null;
  metadata?: Record<string, unknown>;
  /** A file already uploaded to Storage under the brand's folder (see core/storage/uploads). */
  file?: UploadedFile | null;
};

/**
 * Library service of the core. Callers must have checked editor access to
 * the brand. Files are uploaded by the browser straight to Storage under
 * <brand_id>/... beforehand; indexing runs as a job.
 */
export async function createLibraryItem(brandId: string, input: NewLibraryItem): Promise<string> {
  const admin = createAdminClient();
  const filePath = input.file?.path ?? null;
  if (filePath && !filePath.startsWith(`${brandId}/`)) throw new Error("Chemin de fichier invalide.");
  const { data, error } = await admin
    .from("library_items")
    .insert({
      brand_id: brandId,
      type: input.type,
      platform: input.platform,
      title: input.title,
      content_text: input.contentText,
      file_path: filePath,
      source_url: input.sourceUrl ?? null,
      tags: input.tags ?? [],
      notes: input.notes ?? "",
      is_winner: input.isWinner ?? false,
      linked_video_id: input.linkedVideoId ?? null,
      import_id: input.importId ?? null,
      metadata: asJson({ ...(input.metadata ?? {}), fileType: input.file?.type ?? null }),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Création de la référence : ${error?.message}`);
  await enqueueJob("library.index_item", { itemId: data.id }, { brandId, dedupeKey: `library.index_item:${data.id}` });
  if (input.isWinner) invalidateBrandContext(brandId);
  return data.id;
}

export async function updateLibraryItem(
  brandId: string,
  itemId: string,
  patch: Partial<{ title: string; contentText: string; tags: string[]; notes: string; isWinner: boolean; platform: string | null; type: LibraryType }>,
) {
  const admin = createAdminClient();
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.contentText !== undefined) row.content_text = patch.contentText;
  if (patch.tags !== undefined) row.tags = patch.tags;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.isWinner !== undefined) row.is_winner = patch.isWinner;
  if (patch.platform !== undefined) row.platform = patch.platform;
  if (patch.type !== undefined) row.type = patch.type;
  const reindex = patch.contentText !== undefined || patch.title !== undefined || patch.notes !== undefined;
  if (reindex) row.index_status = "pending";
  const { error } = await admin.from("library_items").update(row as never).eq("id", itemId).eq("brand_id", brandId);
  if (error) throw new Error(error.message);
  if (reindex) await enqueueJob("library.index_item", { itemId }, { brandId, dedupeKey: `library.index_item:${itemId}` });
  invalidateBrandContext(brandId);
}

export async function deleteLibraryItem(brandId: string, itemId: string) {
  const admin = createAdminClient();
  const { data: item } = await admin.from("library_items").select("file_path").eq("id", itemId).eq("brand_id", brandId).maybeSingle();
  if (!item) return;
  const { data: chunks } = await admin.from("library_chunks").select("id").eq("library_item_id", itemId);
  await deleteEmbeddings("library_chunk", (chunks ?? []).map((c) => c.id));
  await deleteEmbeddings("library_item", [itemId]);
  if (item.file_path) await admin.storage.from("library").remove([item.file_path]);
  await admin.from("library_items").delete().eq("id", itemId).eq("brand_id", brandId);
  invalidateBrandContext(brandId);
}

export type LibraryHit = {
  chunkId: string;
  itemId: string;
  text: string;
  title: string;
  type: string;
  platform: string | null;
  isWinner: boolean;
  score: number;
};

/** Hybrid search (vector + French full text, RRF) within one brand. */
export async function searchLibrary(
  brandId: string,
  query: string,
  filters: { types?: string[]; platform?: string | null; winnersOnly?: boolean; limit?: number } = {},
): Promise<LibraryHit[]> {
  const admin = createAdminClient();
  let embedding: string | null = null;
  if (query.trim() && hasEnv("VOYAGE_API_KEY")) {
    try {
      embedding = toVectorLiteral(await embedQuery(query));
    } catch {
      embedding = null; // full-text only
    }
  }
  const { data, error } = await admin.rpc("search_library", {
    p_brand_id: brandId,
    p_query: query,
    p_embedding: embedding ?? undefined,
    p_types: filters.types?.length ? filters.types : undefined,
    p_platform: filters.platform ?? undefined,
    p_winners_only: filters.winnersOnly ?? false,
    p_limit: filters.limit ?? 20,
  });
  if (error) throw new Error(`Recherche : ${error.message}`);
  return (data ?? []).map((r) => ({
    chunkId: r.chunk_id,
    itemId: r.library_item_id,
    text: r.chunk_text,
    title: r.item_title,
    type: r.item_type,
    platform: r.item_platform,
    isWinner: r.is_winner,
    score: r.score,
  }));
}

/** Passages to inject into prompts ("examples from the library"). */
export async function libraryExamples(brandId: string, query: string, types: string[], limit = 5): Promise<string> {
  try {
    const hits = await searchLibrary(brandId, query, { types, limit });
    if (hits.length === 0) return "Aucun exemple pertinent dans la bibliothèque.";
    // Imported videos of other creators inspire, they must never be copied.
    const { data } = await createAdminClient()
      .from("library_items")
      .select("id, metadata")
      .in("id", [...new Set(hits.map((h) => h.itemId))])
      .not("import_id", "is", null);
    const foreign = new Set((data ?? []).filter((i) => (i.metadata as Record<string, unknown> | null)?.ownVideo !== true).map((i) => i.id));
    return hits
      .map((h) => `- [${h.type}${h.isWinner ? ", gagnant" : ""}${foreign.has(h.itemId) ? ", vidéo d'un autre créateur : s'en inspirer, ne jamais recopier" : ""}] ${h.title} : ${h.text.slice(0, 500)}`)
      .join("\n");
  } catch {
    return "Bibliothèque indisponible.";
  }
}

export async function signedFileUrl(path: string, expiresIn = 3600): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin.storage.from("library").createSignedUrl(path, expiresIn);
  return data?.signedUrl ?? null;
}

/** Library items of a brand (for pickers: identity generation, references). */
export async function listLibraryItems(brandId: string, opts: { types?: string[]; withFileOnly?: boolean; limit?: number } = {}) {
  const admin = createAdminClient();
  let q = admin
    .from("library_items")
    .select("id, type, title, platform, is_winner, file_path, created_at")
    .eq("brand_id", brandId)
    .order("is_winner", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.types?.length) q = q.in("type", opts.types);
  if (opts.withFileOnly) q = q.not("file_path", "is", null);
  const { data } = await q;
  return data ?? [];
}
