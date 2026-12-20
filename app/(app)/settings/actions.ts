"use server";

import { requireAdmin } from "@/core/auth/session";
import { clearModelOverrideCache, MODEL_TIERS } from "@/core/config/models";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { cancelJob, enqueueJob, retryJob, runWorker } from "@/core/jobs/queue";
import { safeAction, type ActionResult } from "@/lib/action";

export async function saveModelsAction(formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireAdmin();
    const value: Record<string, string> = {};
    for (const tier of MODEL_TIERS) {
      const v = String(formData.get(tier) ?? "").trim();
      if (v) {
        if (!/^claude-[a-z0-9.-]+$/.test(v)) throw new Error(`Identifiant de modèle invalide : ${v}`);
        value[tier] = v;
      }
    }
    const { error } = await createAdminClient().from("app_config").upsert({ key: "models", value: asJson(value), updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    clearModelOverrideCache();
  }, "Modèles enregistrés.");
}

export async function runWorkerNowAction(): Promise<ActionResult> {
  return safeAction(async () => {
    await requireAdmin();
    const r = await runWorker(45_000);
    return r.processed;
  }, "Worker exécuté.");
}

export async function runSchedulerAction(kind: "daily" | "weekly" | "monthly"): Promise<ActionResult> {
  return safeAction(async () => {
    await requireAdmin();
    await enqueueJob(`scheduler.${kind}`, {}, { dedupeKey: `scheduler.${kind}:manual:${new Date().toISOString().slice(0, 13)}` });
  }, "Planification ajoutée à la file.");
}

export async function retryJobAction(id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireAdmin();
    await retryJob(id);
  }, "Tâche relancée.");
}

export async function cancelJobAction(id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireAdmin();
    await cancelJob(id);
  }, "Tâche annulée.");
}
