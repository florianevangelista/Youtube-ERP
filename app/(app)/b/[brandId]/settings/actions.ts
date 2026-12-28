"use server";

import { z } from "zod";
import { requireBrandAccess } from "@/core/auth/session";
import { invalidateBrandContext } from "@/core/brand-context";
import { brandSettingsSchema, parseBrandSettings } from "@/core/brands/settings";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { enqueueJob } from "@/core/jobs/queue";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";

export async function saveGeneralAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    const { brand } = await requireBrandAccess(brandId, "editor");
    const input = z
      .object({ name: z.string().trim().min(1, "Nom requis").max(80), niche: z.string().trim().max(2000), language: z.string().trim().min(2).max(5) })
      .parse({ name: formData.get("name"), niche: formData.get("niche") ?? "", language: formData.get("language") || "fr" });
    const { error } = await createAdminClient().from("brands").update({ name: input.name, niche_description: input.niche, language: input.language }).eq("id", brandId);
    if (error) throw new Error(error.message);
    if (input.niche !== brand.niche_description || input.name !== brand.name) await enqueueJob("brand.embed", { brandId }, { brandId, dedupeKey: `brand.embed:${brandId}` });
    invalidateBrandContext(brandId);
  }, "Marque enregistrée.");
}

const num = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").replace(",", ".").trim();
  return v === "" ? undefined : Number(v);
};

export async function saveSettingsAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    const { brand } = await requireBrandAccess(brandId, "editor");
    const current = parseBrandSettings(brand.settings);
    const candidate = {
      watch: {
        weights: { wF: num(formData, "wF"), wR: num(formData, "wR"), wA: num(formData, "wA"), wS: num(formData, "wS") },
        clusterThreshold: num(formData, "clusterThreshold"),
        halfLifeDays: num(formData, "halfLifeDays"),
        windowDays: num(formData, "windowDays"),
      },
      k: num(formData, "k"),
      retentionDropFactor: num(formData, "retentionDropFactor"),
      alerts: { ownOutperform: num(formData, "ownOutperform"), ownUnderperform: num(formData, "ownUnderperform"), trackedOutlier: num(formData, "trackedOutlier") },
      resources: {
        faceCamera: formData.get("faceCamera") === "on",
        stockFootage: formData.get("stockFootage") === "on",
        motionDesign: formData.get("motionDesign") === "on",
        screenCaptures: formData.get("screenCaptures") === "on",
        illustrations: formData.get("illustrations") === "on",
        notes: String(formData.get("resourceNotes") ?? ""),
      },
    };
    const r = brandSettingsSchema.safeParse({ ...current, ...candidate });
    if (!r.success) {
      const issue = r.error.issues[0]!;
      const hint = issue.code === "too_small" ? `Minimum : ${issue.minimum}.` : issue.code === "too_big" ? `Maximum : ${issue.maximum}.` : "Entrez un nombre valide.";
      throw new FieldError(String(issue.path.at(-1)), hint);
    };
    const { error } = await createAdminClient().from("brands").update({ settings: asJson(r.data) }).eq("id", brandId);
    if (error) throw new Error(error.message);
    invalidateBrandContext(brandId);
  }, "Réglages enregistrés.");
}

export async function syncAccountAction(brandId: string, accountId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const { data: acc } = await createAdminClient().from("platform_accounts").select("platform").eq("id", accountId).eq("brand_id", brandId).maybeSingle();
    if (!acc) throw new Error("Compte introuvable");
    const type = `${acc.platform}.sync_account`;
    await enqueueJob(type, { platformAccountId: accountId }, { brandId, dedupeKey: `${type}:${accountId}` });
  }, "Synchronisation programmée (traitée par le worker).");
}

/** Disconnects an account: tokens deleted, account kept as history (videos stay in the catalog). */
export async function disconnectAccountAction(brandId: string, accountId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "owner");
    const admin = createAdminClient();
    const { data: acc } = await admin.from("platform_accounts").select("id").eq("id", accountId).eq("brand_id", brandId).maybeSingle();
    if (!acc) throw new Error("Compte introuvable");
    await admin.from("oauth_tokens").delete().eq("platform_account_id", accountId);
    await admin.from("platform_accounts").update({ status: "disconnected", status_detail: "Déconnecté par l'utilisateur" }).eq("id", accountId);
    invalidateBrandContext(brandId);
  }, "Compte déconnecté.");
}

export async function deleteBrandAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    const { brand } = await requireBrandAccess(brandId, "owner");
    if (String(formData.get("confirm") ?? "").trim() !== brand.name) throw new FieldError("confirm", "Saisissez exactement le nom de la marque pour confirmer.");
    const admin = createAdminClient();
    for (const folder of [brandId, `${brandId}/files`, `${brandId}/thumbnails`]) {
      // remove() empties the listing, so keep listing the first page until it is empty.
      for (let guard = 0; guard < 100; guard++) {
        const { data: files } = await admin.storage.from("library").list(folder, { limit: 1000 });
        const paths = (files ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
        if (!paths.length) break;
        await admin.storage.from("library").remove(paths);
      }
    }
    const { error } = await admin.from("brands").delete().eq("id", brandId);
    if (error) throw new Error(error.message);
  }, "Marque supprimée.");
}
