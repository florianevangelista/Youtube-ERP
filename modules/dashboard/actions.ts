"use server";

import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { linkPublication } from "@/core/contents/service";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";

export async function resolveAlertAction(brandId: string, alertId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await createAdminClient().from("alerts").update({ resolved_at: new Date().toISOString() }).eq("id", alertId).eq("brand_id", brandId);
  });
}

export async function linkPublicationAction(brandId: string, contentId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const videoId = String(formData.get("videoId") ?? "");
    if (!videoId) throw new FieldError("videoId", "Choisissez une vidéo.");
    await linkPublication(brandId, contentId, videoId, formData.get("trial") === "on");
  }, "Publication reliée au contenu.");
}
