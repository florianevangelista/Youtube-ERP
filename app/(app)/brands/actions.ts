"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/core/auth/session";
import { createUserClient } from "@/core/db/server";
import { enqueueJob } from "@/core/jobs/queue";
import { errorMessage, type ActionResult } from "@/lib/action";

const schema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(80),
  niche: z.string().trim().max(2000).default(""),
  language: z.string().trim().min(2).max(5).default("fr"),
});

export async function createBrandAction(formData: FormData): Promise<ActionResult> {
  let brandId: string;
  try {
    await requireUser();
    const input = schema.parse({ name: formData.get("name"), niche: formData.get("niche") ?? "", language: formData.get("language") || "fr" });
    const supabase = await createUserClient();
    const { data, error } = await supabase.rpc("create_brand", { p_name: input.name, p_niche_description: input.niche, p_language: input.language });
    if (error || !data) throw new Error(error?.message ?? "Création impossible");
    brandId = data;
    if (input.niche) await enqueueJob("brand.embed", { brandId }, { brandId, dedupeKey: `brand.embed:${brandId}` });
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Formulaire invalide") : errorMessage(e) };
  }
  redirect(`/b/${brandId}/settings?created=1`);
}
