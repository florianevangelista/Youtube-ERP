"use server";

import { z } from "zod";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import {
  activateIdentity,
  generateVisualIdentity,
  generateWritingIdentity,
  proposeWritingRevision,
  rejectIdentity,
  resetFormatTemplate,
  saveEditedIdentity,
  saveFormatTemplate,
} from "@/core/identities/service";
import { TEMPLATE_FORMAT_LABELS, type TemplateFormat } from "@/core/identities/format-templates";
import { signedFileUrl } from "@/core/library/service";
import { identityVisualSchema, identityWritingSchema } from "@/prompts/schemas";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";

export async function generateWritingAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const ids = formData.getAll("items").map(String);
    if (ids.length === 0) throw new Error("Sélectionnez des références (idéalement 5 à 20 scripts).");
    await generateWritingIdentity(brandId, ids);
  }, "Proposition d'identité d'écriture prête : relisez-la puis validez.");
}

export async function generateVisualAction(brandId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const ids = formData.getAll("items").map(String);
    if (ids.length === 0) throw new Error("Sélectionnez des visuels de référence.");
    const { data: items } = await createAdminClient().from("library_items").select("id, file_path").eq("brand_id", brandId).in("id", ids);
    const urls = new Map<string, string>();
    for (const it of items ?? []) {
      if (!it.file_path) continue;
      const url = await signedFileUrl(it.file_path, 900);
      if (url) urls.set(it.id, url);
    }
    await generateVisualIdentity(brandId, ids, urls);
  }, "Proposition d'identité visuelle prête : relisez-la puis validez.");
}

export async function activateIdentityAction(brandId: string, id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await activateIdentity(brandId, id);
  }, "Version validée : elle s'applique désormais à tous les outils.");
}

export async function rejectIdentityAction(brandId: string, id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await rejectIdentity(brandId, id);
  }, "Version rejetée.");
}

export async function saveIdentityJsonAction(brandId: string, kind: "writing" | "visual", formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(formData.get("profile") ?? ""));
    } catch {
      throw new Error("JSON invalide");
    }
    const schema = kind === "writing" ? identityWritingSchema : identityVisualSchema;
    const r = schema.safeParse(parsed);
    if (!r.success) throw new FieldError("profile", `Fiche invalide : ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`);
    await saveEditedIdentity(brandId, kind, r.data, String(formData.get("summary") ?? "Modification manuelle"));
  }, "Nouvelle version enregistrée en brouillon : validez-la pour l'appliquer.");
}

export async function proposeRevisionAction(brandId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const admin = createAdminClient();
    const { data: diffs } = await admin.from("edit_diffs").select("id, diff_summary").eq("brand_id", brandId).is("applied_identity_version", null).order("created_at", { ascending: false }).limit(20);
    const summaries = (diffs ?? [])
      .map((d) => {
        const s = d.diff_summary as { summary?: string; rules?: { statement: string; example: string }[] };
        return [s.summary, ...(s.rules ?? []).map((r) => `- ${r.statement} (ex. : ${r.example})`)].filter(Boolean).join("\n");
      })
      .filter(Boolean);
    if (summaries.length === 0) throw new Error("Aucun écart entre scripts générés et finaux à exploiter pour l'instant.");
    await proposeWritingRevision(brandId, summaries);
    const { data: active } = await admin.from("identities").select("version").eq("brand_id", brandId).eq("kind", "writing").eq("active", true).maybeSingle();
    await admin.from("edit_diffs").update({ applied_identity_version: active?.version ?? 0 }).in("id", (diffs ?? []).map((d) => d.id));
  }, "Révision proposée à partir de vos modifications : relisez-la puis validez.");
}

const blockSchema = z.object({ id: z.string().min(1), name: z.string().min(1), role: z.string(), targetSeconds: z.number().nullable(), rules: z.array(z.string()) });

export async function saveTemplateAction(brandId: string, format: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    if (!(format in TEMPLATE_FORMAT_LABELS)) throw new Error("Format inconnu");
    let blocks: unknown;
    try {
      blocks = JSON.parse(String(formData.get("blocks") ?? ""));
    } catch {
      throw new Error("JSON des blocs invalide");
    }
    const r = z.array(blockSchema).min(1).safeParse(blocks);
    if (!r.success) throw new FieldError("blocks", `Blocs invalides : ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`);
    const wpmRaw = String(formData.get("wpm") ?? "").trim();
    const wpm = wpmRaw ? Number(wpmRaw) : null;
    if (wpm != null && (!Number.isFinite(wpm) || wpm < 60 || wpm > 300)) throw new Error("Débit entre 60 et 300 mots/minute");
    await saveFormatTemplate(brandId, format as TemplateFormat, String(formData.get("name") ?? "").trim() || TEMPLATE_FORMAT_LABELS[format as TemplateFormat], r.data, wpm);
  }, "Gabarit enregistré.");
}

export async function resetTemplateAction(brandId: string, format: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    if (!(format in TEMPLATE_FORMAT_LABELS)) throw new Error("Format inconnu");
    await resetFormatTemplate(brandId, format as TemplateFormat);
  }, "Gabarit réinitialisé à la formule par défaut.");
}
