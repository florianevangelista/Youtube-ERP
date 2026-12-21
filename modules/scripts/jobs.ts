import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { compactDiff, diffStats, diffWords } from "@/core/analytics/text-diff";
import { runPrompt } from "@/core/llm/run-prompt";

/** Learns from the user's corrections: generated vs final script. */
const editDiff: JobHandler = async (payload, { admin }) => {
  const { data: rows } = await admin.from("scripts").select("id, brand_id, text").in("id", [String(payload.generatedId), String(payload.finalId)]);
  const gen = rows?.find((r) => r.id === payload.generatedId);
  const fin = rows?.find((r) => r.id === payload.finalId);
  if (!gen || !fin) return;
  const ops = diffWords(gen.text, fin.text);
  const stats = diffStats(ops);
  let summary: unknown = { stats };
  if (hasEnv("ANTHROPIC_API_KEY") && (stats.inserted > 0 || stats.deleted > 0)) {
    const res = await runPrompt("script.editdiff", { diff: compactDiff(ops).slice(0, 20_000), stats }, { module: "scripts", brandId: gen.brand_id });
    summary = { stats, ...res.output };
  }
  const { data: identity } = await admin.from("identities").select("version").eq("brand_id", gen.brand_id).eq("kind", "writing").eq("active", true).maybeSingle();
  await admin.from("edit_diffs").insert({
    brand_id: gen.brand_id,
    generated_script_id: gen.id,
    final_script_id: fin.id,
    diff_summary: asJson(summary),
    applied_identity_version: identity?.version ?? null,
  });
  return { result: asJson(stats) };
};

const handlers: Record<string, JobHandler> = { "scripts.editdiff": editDiff };
export default handlers;
