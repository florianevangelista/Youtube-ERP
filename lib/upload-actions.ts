"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { createUpload, UPLOAD_KINDS, type UploadKind } from "@/core/storage/uploads";
import { safeAction, type ActionResult } from "@/lib/action";

/** Returns a signed URL token so the browser can upload a file straight to Storage. */
export async function requestUploadAction(
  brandId: string,
  kind: UploadKind,
  file: { name: string; size: number; type: string },
): Promise<ActionResult<{ path: string; token: string }>> {
  return safeAction(async () => {
    if (!UPLOAD_KINDS.includes(kind)) throw new Error("Type d'envoi inconnu.");
    await requireBrandAccess(brandId, "editor");
    return createUpload(brandId, kind, {
      name: String(file?.name ?? ""),
      size: Number(file?.size),
      type: String(file?.type ?? ""),
    });
  });
}
