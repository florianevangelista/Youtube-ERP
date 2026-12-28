"use server";

import { randomUUID } from "node:crypto";
import { requireBrandAccess } from "@/core/auth/session";
import { getBrandContext, rulesFor, rulesToPrompt, writingIdentityToPrompt } from "@/core/brand-context";
import { hasEnv } from "@/core/config/env";
import { createAdminClient } from "@/core/db/admin";
import { parseVector } from "@/core/db/helpers";
import { getContent, scriptMaterial, updateContent } from "@/core/contents/service";
import { embedQuery } from "@/core/embeddings/voyage";
import { upsertEmbeddings } from "@/core/embeddings/store";
import { nicheVideos, titleCorpus } from "@/core/engine/queries";
import { LOCK_IN_TABLE } from "@/core/identities/format-templates";
import { libraryExamples } from "@/core/library/service";
import { runPrompt } from "@/core/llm/run-prompt";
import { cosine } from "@/core/analytics/vector";
import { confidenceFromMethod, filterTitle, knnPredict, nearDuplicates, ridgePredict, selectDiverseTop } from "@/core/analytics/titles";
import { FieldError, safeAction, type ActionResult } from "@/lib/action";
import { chooseModel } from "./scoring";

const TITLE_COUNT = 25;
const HOOK_COUNT = 5;

function maxLengthFor(platform: string): number {
  return platform === "youtube" ? 100 : 150;
}

/** The 20 niche titles at 3x or more closest to the topic (with their structure). */
async function nicheTopTitles(brandId: string, format: string, topic: string): Promise<string> {
  const videos = await nicheVideos(brandId, { format, minScore: 3, sinceDays: 365, limit: 300, withFeatures: true });
  if (videos.length === 0) return "Aucune vidéo de la niche à 3× ou plus pour l'instant.";
  let ordered = videos;
  if (hasEnv("VOYAGE_API_KEY") && topic.trim()) {
    const corpus = await titleCorpus(brandId, format);
    const byId = new Map(corpus.map((c) => [c.id, c.vector]));
    const q = await embedQuery(topic);
    ordered = [...videos].sort((a, b) => {
      const va = byId.get(a.id);
      const vb = byId.get(b.id);
      return (vb ? cosine(q, vb) : -1) - (va ? cosine(q, va) : -1);
    });
  }
  return ordered
    .slice(0, 20)
    .map((v) => `- ${v.title} (${v.score?.score.toFixed(1)}×${v.features?.title?.structure ? `, ${v.features.title.structure}` : ""})`)
    .join("\n");
}

/**
 * Generates 25 titles, filters them (duplicates, length, forbidden words,
 * promise kept by the script), ranks the rest and keeps 3 diverse ones.
 */
export async function generateTitlesAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const content = await getContent(brandId, contentId);
    if (!content) throw new Error("Contenu introuvable");
    const ctx = await getBrandContext(brandId, ["brand", "writingIdentity", "rules", "winners"]);
    const platform = content.target_platforms[0] ?? "youtube";
    const format = content.format;
    const script = await scriptMaterial(brandId, contentId, 5000);
    const topic = [content.working_title, content.brief.topic, content.brief.angle, content.brief.promise].filter(Boolean).join(" — ");
    const prefs = ctx.writingIdentity?.profile.titles;
    const forbidden = [...(prefs?.forbiddenWords ?? []), ...(ctx.writingIdentity?.profile.forbidden ?? [])];
    const maxLength = maxLengthFor(platform);
    const nicheTop = await nicheTopTitles(brandId, format, topic);
    const rules = rulesToPrompt(rulesFor(ctx, ["title"], platform, format));

    const gen = await runPrompt(
      "titles.generate",
      {
        count: TITLE_COUNT,
        format: format === "long" ? "format long" : "format court",
        platform,
        brandName: ctx.brand.name,
        niche: ctx.brand.nicheDescription || "(non renseignée)",
        maxLength,
        titlePreferences: prefs ? `structures préférées : ${prefs.preferredStructures.join(", ") || "—"} ; longueur : ${prefs.length || "—"}` : "aucune identité validée",
        topic: topic || content.working_title,
        scriptSummary: script.summary || "(pas encore de script : base-toi sur le sujet et la promesse)",
        nicheTopTitles: nicheTop,
        examples: await libraryExamples(brandId, topic || content.working_title, ["title"], 6),
        rules,
      },
      { module: "titles", brandId },
    );

    // 1. Code filters (length, forbidden words, exact duplicates).
    const seen = new Set<string>();
    const candidates = gen.output.titles.map((t) => {
      const text = t.text.trim();
      let reason = filterTitle(text, { maxLength, forbidden });
      const key = text.toLowerCase();
      if (!reason && seen.has(key)) reason = "doublon";
      seen.add(key);
      return { text, structure: t.structure, reason, promiseKept: null as boolean | null, promiseReason: null as string | null, score: null as number | null, rankReason: null as string | null };
    });

    // 2. Store the batch, then compute embeddings once (stored for later reuse).
    const admin = createAdminClient();
    const batchId = randomUUID();
    const { data: inserted, error } = await admin
      .from("title_candidates")
      .insert(candidates.map((c) => ({ brand_id: brandId, content_item_id: contentId, batch_id: batchId, text: c.text, structure: c.structure, kind: "title" as const, status: c.reason ? ("rejected" as const) : ("kept" as const), reject_reason: c.reason })))
      .select("id, text");
    if (error || !inserted) throw new Error(`Enregistrement des titres : ${error?.message}`);
    const ids = inserted.map((r) => r.id);

    const vectors: (number[] | null)[] = candidates.map(() => null);
    if (hasEnv("VOYAGE_API_KEY")) {
      await upsertEmbeddings(ids.map((id, i) => ({ entityType: "title_candidate", entityId: id, kind: "title", text: candidates[i]!.text, brandId })));
      const { data: embs } = await admin.from("embeddings").select("entity_id, vector").eq("entity_type", "title_candidate").eq("kind", "title").in("entity_id", ids);
      const byId = new Map((embs ?? []).map((e) => [e.entity_id, parseVector(e.vector)]));
      ids.forEach((id, i) => (vectors[i] = byId.get(id) ?? null));
      // near-duplicates (>= 0.92) among titles still kept
      const keptIdx = candidates.map((c, i) => (!c.reason && vectors[i] ? i : -1)).filter((i) => i >= 0);
      const dup = nearDuplicates(keptIdx.map((i) => vectors[i]!), 0.92);
      for (const d of dup) candidates[keptIdx[d]!]!.reason = "quasi-doublon (similarité ≥ 0,92)";
    }

    // 3. Promise check (only when a script exists).
    let kept = candidates.map((c, i) => ({ c, i })).filter((x) => !x.c.reason);
    if (script.hasScript && kept.length > 0) {
      const res = await runPrompt(
        "titles.promise",
        { scriptSummary: script.summary, titles: kept.map((x, j) => `${j} : ${x.c.text}`).join("\n") },
        { module: "titles", brandId },
      );
      for (const r of res.output.results) {
        const target = kept[r.index];
        if (!target) continue;
        target.c.promiseKept = r.kept;
        target.c.promiseReason = r.reason;
        if (!r.kept) target.c.reason = "promesse non tenue par le script";
      }
      kept = kept.filter((x) => !x.c.reason);
    }

    // 4. Ranking: kNN / ridge when the niche corpus allows it, else Claude (low confidence).
    const corpus = hasEnv("VOYAGE_API_KEY") ? await titleCorpus(brandId, format) : [];
    const model = chooseModel(corpus);
    let method: "claude" | "knn" | "ridge" = model.method;
    const neighbours = new Map<number, number>();
    if (model.method !== "claude" && kept.every((x) => vectors[x.i])) {
      for (const x of kept) {
        const v = vectors[x.i]!;
        if (model.method === "ridge") {
          x.c.score = Math.exp(ridgePredict(model.model, v));
        } else {
          const p = knnPredict(v, model.corpus);
          x.c.score = p ? Math.exp(p.logScore) : null;
          neighbours.set(x.i, p?.neighbours ?? 0);
        }
      }
    } else {
      method = "claude";
      if (kept.length > 0) {
        const res = await runPrompt(
          "titles.rank",
          { platform, nicheTopTitles: nicheTop, rules, titles: kept.map((x, j) => `${j} : ${x.c.text}`).join("\n") },
          { module: "titles", brandId },
        );
        for (const r of res.output.ranking) {
          const target = kept[r.index];
          if (!target) continue;
          target.c.score = r.score;
          target.c.rankReason = r.reason;
        }
      }
    }

    // 5. Three diverse best titles (different structures, similarity < 0.85).
    const rankable = kept.map((x) => ({ index: x.i, vector: vectors[x.i] ?? [], structure: x.c.structure, score: x.c.score ?? 0 }));
    const top = selectDiverseTop(rankable, 3, 0.85);
    const order = [...kept].sort((a, b) => (b.c.score ?? 0) - (a.c.score ?? 0)).map((x) => x.i);

    await Promise.all(
      candidates.map((c, i) =>
        admin
          .from("title_candidates")
          .update({
            status: c.reason ? "rejected" : "kept",
            reject_reason: c.reason,
            promise_kept: c.promiseKept,
            promise_reason: c.promiseReason ?? c.rankReason,
            predicted_score: c.score,
            scoring_method: c.reason ? null : method,
            confidence: c.reason ? null : confidenceFromMethod(method, neighbours.get(i)),
            rank: top.includes(i) ? top.indexOf(i) + 1 : order.includes(i) ? 3 + order.filter((o) => !top.includes(o)).indexOf(i) + 1 : null,
            ab_variant: top.includes(i) ? String.fromCharCode(65 + top.indexOf(i)) : null,
          })
          .eq("id", ids[i]!),
      ),
    );
    if (content.status === "scripting" || content.status === "idea") await updateContent(brandId, contentId, { status: "packaging" });
  }, "Titres générés et classés.");
}

/** Five on-screen hook text variants (short formats: no title A/B test). */
export async function generateHookTextsAction(brandId: string, contentId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const content = await getContent(brandId, contentId);
    if (!content) throw new Error("Contenu introuvable");
    const ctx = await getBrandContext(brandId, ["writingIdentity"]);
    const script = await scriptMaterial(brandId, contentId, 3000);
    if (!script.hasScript) throw new Error("Écrivez d'abord le script : les variantes d'accroche en dépendent.");
    const res = await runPrompt(
      "hooks.variants",
      {
        count: HOOK_COUNT,
        platform: content.target_platforms[0] ?? "instagram",
        lockInTable: LOCK_IN_TABLE.map((r) => `- ${r.risk} → ${r.method} (${r.label})`).join("\n"),
        hook: script.hook ?? "",
        script: script.summary,
        writingIdentity: writingIdentityToPrompt(ctx),
      },
      { module: "titles", brandId },
    );
    const batchId = randomUUID();
    const { error } = await createAdminClient()
      .from("title_candidates")
      .insert(
        res.output.variants.map((v, i) => ({
          brand_id: brandId,
          content_item_id: contentId,
          batch_id: batchId,
          text: v.text,
          structure: v.method,
          kind: "hook_text" as const,
          status: "kept" as const,
          rank: i + 1,
          scoring_method: "claude",
          confidence: "low" as const,
          ab_variant: String.fromCharCode(65 + i),
        })),
      );
    if (error) throw new Error(error.message);
  }, "Variantes d'accroche générées.");
}

/** Marks a candidate as the chosen one (one per kind). */
export async function selectTitleAction(brandId: string, contentId: string, candidateId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const admin = createAdminClient();
    const { data: cand } = await admin.from("title_candidates").select("kind, text").eq("id", candidateId).eq("brand_id", brandId).maybeSingle();
    if (!cand) throw new Error("Titre introuvable");
    await admin.from("title_candidates").update({ selected: false }).eq("content_item_id", contentId).eq("brand_id", brandId).eq("kind", cand.kind);
    await admin.from("title_candidates").update({ selected: true }).eq("id", candidateId);
    if (cand.kind === "title") await updateContent(brandId, contentId, { workingTitle: cand.text });
  }, "Sélection enregistrée.");
}

/** Adds a title written by hand (kept, unscored). */
export async function addManualTitleAction(brandId: string, contentId: string, formData: FormData): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    const text = String(formData.get("text") ?? "").trim();
    const kind = formData.get("kind") === "hook_text" ? "hook_text" : "title";
    if (!text) throw new FieldError("text", "Saisissez un texte.");
    const { error } = await createAdminClient()
      .from("title_candidates")
      .insert({ brand_id: brandId, content_item_id: contentId, batch_id: randomUUID(), text, kind, status: "kept", scoring_method: "manual", structure: "manual" });
    if (error) throw new Error(error.message);
  }, "Ajouté.");
}

/** Sets the A/B variant letter (A, B, C) or clears it. */
export async function setAbVariantAction(brandId: string, candidateId: string, variant: string | null): Promise<ActionResult> {
  return safeAction(async () => {
    await requireBrandAccess(brandId, "editor");
    await createAdminClient().from("title_candidates").update({ ab_variant: variant }).eq("id", candidateId).eq("brand_id", brandId);
  });
}
