"use server";

import { z } from "zod";
import { requireBrandAccess } from "@/core/auth/session";
import { CONTENT_STATUSES, createContent, deleteContent, updateContent, type ContentBrief } from "@/core/contents/service";
import { safeAction, type ActionResult } from "@/lib/action";

const PLATFORMS = ["youtube", "instagram", "tiktok"] as const;

export async function createContentAction(brandId: string, formData: FormData): Promise<ActionResult<string>> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const title = String(formData.get("title") ?? "").trim();
    if (!title) throw new Error("Titre de travail requis");
    const format = formData.get("format") === "short" ? "short" : "long";
    const platforms = formData.getAll("platforms").map(String).filter((p) => (PLATFORMS as readonly string[]).includes(p));
    const topic = String(formData.get("topic") ?? "").trim();
    return createContent(brandId, { workingTitle: title, format, targetPlatforms: platforms.length ? platforms : ["youtube"], brief: topic ? { topic } : {} });
  }, "Contenu créé.");
}

export async function moveContentAction(brandId: string, contentId: string, status: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const s = z.enum(CONTENT_STATUSES).parse(status);
    await updateContent(brandId, contentId, { status: s });
  });
}

const briefSchema = z.object({
  workingTitle: z.string().trim().min(1, "Titre de travail requis").max(200),
  format: z.enum(["long", "short"]),
  platforms: z.array(z.enum(PLATFORMS)).min(1, "Choisissez au moins une plateforme"),
  topic: z.string().trim().max(500),
  angle: z.string().trim().max(1000),
  promise: z.string().trim().max(1000),
  audience: z.string().trim().max(1000),
  points: z.string().max(5000),
  proofs: z.string().max(5000),
  cta: z.string().trim().max(1000),
  notes: z.string().max(10000),
  minSeconds: z.coerce.number().int().min(0).max(36000).optional(),
  maxSeconds: z.coerce.number().int().min(0).max(36000).optional(),
});

export async function saveBriefAction(brandId: string, contentId: string, current: ContentBrief, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const raw = Object.fromEntries(["workingTitle", "format", "topic", "angle", "promise", "audience", "points", "proofs", "cta", "notes"].map((k) => [k, String(formData.get(k) ?? "")]));
    const min = String(formData.get("minSeconds") ?? "");
    const max = String(formData.get("maxSeconds") ?? "");
    const r = briefSchema.safeParse({ ...raw, platforms: formData.getAll("platforms").map(String), minSeconds: min || undefined, maxSeconds: max || undefined });
    if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Formulaire invalide");
    const v = r.data;
    if (v.minSeconds != null && v.maxSeconds != null && v.minSeconds > v.maxSeconds) throw new Error("La durée minimale dépasse la maximale");
    const brief: ContentBrief = {
      ...current,
      topic: v.topic || undefined,
      angle: v.angle || undefined,
      promise: v.promise || undefined,
      audience: v.audience || undefined,
      points: v.points.split("\n").map((s) => s.trim()).filter(Boolean),
      proofs: v.proofs || undefined,
      cta: v.cta || undefined,
      notes: v.notes || undefined,
      targetSeconds: v.minSeconds != null && v.maxSeconds != null ? { min: v.minSeconds, max: v.maxSeconds } : null,
    };
    await updateContent(brandId, contentId, { workingTitle: v.workingTitle, format: v.format, targetPlatforms: v.platforms, brief });
  }, "Brief enregistré.");
}

export async function deleteContentAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await deleteContent(brandId, contentId);
  }, "Contenu supprimé.");
}
