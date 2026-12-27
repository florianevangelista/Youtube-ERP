"use server";

import { after } from "next/server";
import { requireBrandAccess } from "@/core/auth/session";
import { createLibraryItem, deleteLibraryItem, updateLibraryItem, LIBRARY_TYPES, type LibraryType } from "@/core/library/service";
import { deleteVideoImport, retryVideoImport, startVideoImport } from "@/core/library/import";
import { runWorker } from "@/core/jobs/queue";
import { uploadedFileFromForm } from "@/core/storage/uploads";
import { safeAction, type ActionResult } from "@/lib/action";

/** Starts queued work right after the response instead of at the next cron tick. */
function workSoon() {
  after(async () => {
    await runWorker(30_000);
  });
}

export async function importVideoAction(brandId: string, formData: FormData): Promise<ActionResult<string>> {
  let message = "Vidéo trouvée : l'analyse démarre, comptez 1 à 5 minutes.";
  const res = await safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const { importId, existing } = await startVideoImport(brandId, String(formData.get("url") ?? ""));
    if (existing) message = "Cette vidéo est déjà dans la bibliothèque.";
    else workSoon();
    return importId;
  });
  return res.ok ? { ...res, message } : res;
}

export async function retryVideoImportAction(brandId: string, importId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await retryVideoImport(brandId, importId);
    workSoon();
  }, "Nouvelle analyse lancée.");
}

export async function deleteVideoImportAction(brandId: string, importId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await deleteVideoImport(brandId, importId);
  }, "Vidéo et références supprimées.");
}

export async function addLibraryItemAction(brandId: string, formData: FormData): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const type = String(formData.get("type") ?? "other") as LibraryType;
    if (!LIBRARY_TYPES.includes(type)) throw new Error("Type invalide");
    const platform = String(formData.get("platform") ?? "");
    const file = await uploadedFileFromForm(brandId, "library", formData);
    const title = String(formData.get("title") ?? "").trim();
    const contentText = String(formData.get("contentText") ?? "");
    if (!title && !contentText.trim() && !file) throw new Error("Ajoutez au moins un titre, un texte ou un fichier.");
    const format = String(formData.get("format") ?? "");
    const durationS = Number(formData.get("durationS") ?? "");
    return createLibraryItem(brandId, {
      type,
      platform: platform || null,
      title: title || (file ? file.name : contentText.slice(0, 60)),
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
      file,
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
