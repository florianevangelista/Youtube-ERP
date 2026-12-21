import "server-only";
import { createAdminClient } from "@/core/db/admin";
import type { Tables } from "@/core/db/helpers";

export type TitleCandidate = Tables<"title_candidates">;

/** Latest batch of each kind for a content, plus manual additions. */
export async function titleBatches(brandId: string, contentId: string) {
  const { data } = await createAdminClient()
    .from("title_candidates")
    .select("*")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId)
    .order("created_at", { ascending: false })
    .limit(400);
  const rows = data ?? [];
  const latest = (kind: "title" | "hook_text") => {
    const generated = rows.filter((r) => r.kind === kind && r.scoring_method !== "manual");
    const batch = generated[0]?.batch_id;
    const inBatch = generated.filter((r) => r.batch_id === batch);
    const manual = rows.filter((r) => r.kind === kind && r.scoring_method === "manual");
    const selected = rows.find((r) => r.kind === kind && r.selected) ?? null;
    return { batch: inBatch, manual, selected, batches: new Set(generated.map((r) => r.batch_id)).size };
  };
  return { titles: latest("title"), hooks: latest("hook_text") };
}
