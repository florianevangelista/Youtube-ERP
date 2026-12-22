import "server-only";
import { createAdminClient } from "@/core/db/admin";

/**
 * Direct browser-to-Storage uploads. Files never go through the app server
 * (Vercel caps request bodies at 4.5 MB): the server hands out a signed upload
 * URL for a path it chose under the brand's folder, the browser uploads to it,
 * and the form then sends only the path back, which is checked here.
 */
export const UPLOAD_BUCKET = "library";
// Same limit as the bucket (supabase/migrations/..._library_and_embeddings.sql).
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const UPLOAD_KINDS = ["library", "thumbnail"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

export type UploadedFile = { path: string; name: string; type: string };

function folder(brandId: string, kind: UploadKind): string {
  return kind === "thumbnail" ? `${brandId}/thumbnails/` : `${brandId}/files/`;
}

function safeName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/^_+/, "");
  return (cleaned || "fichier").slice(-80);
}

/** Validates a file before upload and returns a signed upload URL for it. Caller must check editor access. */
export async function createUpload(
  brandId: string,
  kind: UploadKind,
  file: { name: string; size: number; type: string },
): Promise<{ path: string; token: string }> {
  if (!Number.isFinite(file.size) || file.size <= 0) throw new Error("Fichier vide.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Fichier trop lourd (50 Mo maximum).");
  if (kind === "thumbnail" && !file.type.startsWith("image/")) throw new Error("Le fichier doit être une image.");
  const path = `${folder(brandId, kind)}${crypto.randomUUID()}-${safeName(file.name)}`;
  const { data, error } = await createAdminClient().storage.from(UPLOAD_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Préparation de l'envoi : ${error?.message ?? "erreur inconnue"}`);
  return { path: data.path, token: data.token };
}

/**
 * Reads the uploaded-file fields of a form (filePath, fileName, fileType) and
 * checks the file sits in the brand's folder for this kind and really exists.
 * Returns null when the form carries no file.
 */
export async function uploadedFileFromForm(brandId: string, kind: UploadKind, formData: FormData): Promise<UploadedFile | null> {
  const path = String(formData.get("filePath") ?? "").trim();
  if (!path) return null;
  const prefix = folder(brandId, kind);
  if (!path.startsWith(prefix) || path.includes("..") || path.slice(prefix.length).includes("/")) {
    throw new Error("Chemin de fichier invalide.");
  }
  const { data, error } = await createAdminClient().storage.from(UPLOAD_BUCKET).exists(path);
  if (error || !data) throw new Error("Le fichier n'a pas été reçu : renvoyez-le.");
  return {
    path,
    name: String(formData.get("fileName") ?? "").slice(0, 200) || path.slice(prefix.length),
    type: String(formData.get("fileType") ?? "").slice(0, 100),
  };
}
