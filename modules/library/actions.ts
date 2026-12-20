"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { createLibraryItem, deleteLibraryItem, updateLibraryItem, LIBRARY_TYPES, type LibraryType } from "@/core/library/service";
import { safeAction, type ActionResult } from "@/lib/action";

export async function addLibraryItemAction(brandId: string, formData: FormData): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const type = String(formData.get("type") ?? "other") as LibraryType;
    if (!LIBRARY_TYPES.includes(type)) throw new Error("Type invalide");
    const platform = String(formData.get("platform") ?? "");
    const file = formData.get("file");
    const title = String(formData.get("title") ?? "").trim();
    const contentText = String(formData.get("contentText") ?? "");
    const hasFile = file instanceof File && file.size > 0;
    if (!title && !contentText.trim() && !hasFile) throw new Error("Ajoutez au moins un titre, un texte ou un fichier.");
    const format = String(formData.get("format") ?? "");
    const durationS = Number(formData.get("durationS") ?? "");
    return createLibraryItem(brandId, {
      type,
      platform: platform || null,
      title: title || (hasFile ? (file as File).name : contentText.slice(0, 60)),
      contentText,
      sourceUrl: String(formData.get("sourceUrl") ?? "") || null,
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: String(formData.get("notes") ?? ""),
      isWinner: formData.get("isWinner") === "on",
      metadata: {
        ...(format === "short" || format === "long" ? { format } : {}),
        ...(Number.isFinite(durationS) && durationS > 0 ? { durationS } : {}),
      },
      file: hasFile ? { name: (file as File).name, type: (file as File).type, bytes: await (file as File).arrayBuffer() } : null,
    });
  }, "Référence ajoutée, indexation en cours.");
}

export async function toggleWinnerAction(brandId: string, itemId: string, isWinner: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await updateLibraryItem(brandId, itemId, { isWinner });
  });
}

export async function updateLibraryItemAction(brandId: string, itemId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await updateLibraryItem(brandId, itemId, {
      title: String(formData.get("title") ?? ""),
      contentText: String(formData.get("contentText") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }, "Référence mise à jour.");
}

export async function deleteLibraryItemAction(brandId: string, itemId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await deleteLibraryItem(brandId, itemId);
  }, "Référence supprimée.");
}
