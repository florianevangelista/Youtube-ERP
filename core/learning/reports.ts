import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { verifyNumbers } from "@/core/analytics/numbers";
import { formatEffect } from "@/core/analytics/blending";
import { runPrompt } from "@/core/llm/run-prompt";
import { getBrandContext, rulesToPrompt } from "@/core/brand-context";
import { primaryScores } from "@/core/engine/scores";
import type { ReportOutput } from "@/prompts/schemas";

function round(n: number | null | undefined, d = 2): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Facts of the period, computed by code. The AI may only cite these numbers. */
export async function reportData(brandId: string, start: Date, end: Date) {
  const admin = createAdminClient();
  const { data: accounts } = await admin.from("platform_accounts").select("id, platform, handle").eq("brand_id", brandId).neq("status", "disconnected");
  const accountIds = (accounts ?? []).map((a) => a.id);
  const { data: published } = accountIds.length
    ? await admin
        .from("videos")
        .select("id, title, platform, format, published_at")
        .in("platform_account_id", accountIds)
        .gte("published_at", start.toISOString())
        .lt("published_at", end.toISOString())
    : { data: [] as { id: string; title: string; platform: string; format: string; published_at: string }[] };
  const ownIds = (published ?? []).map((v) => v.id);
  const scores = await primaryScores(ownIds);
  const { data: metrics } = ownIds.length
    ? await admin
        .from("own_video_metrics")
        .select("video_id, views, engaged_views, impressions_ctr, avg_view_pct, avg_view_duration_s, shares, likes")
        .eq("kind", "lifetime")
        .in("video_id", ownIds)
    : { data: [] };
  const metricsBy = new Map((metrics ?? []).map((m) => [m.video_id, m]));
  const ownVideos = (published ?? []).map((v) => {
    const s = scores.get(v.id);
    const m = metricsBy.get(v.id);
    return {
      id: v.id,
      title: v.title,
      platform: v.platform,
      format: v.format,
      publishedAt: v.published_at.slice(0, 10),
      score: round(s?.score ?? null),
      scoreAgePoint: s?.agePoint ?? null,
      views: m?.views ?? null,
      engagedViews: m?.engaged_views ?? null,
      ctrPercent: m?.impressions_ctr != null ? round(Number(m.impressions_ctr) * 100, 1) : null,
      avgViewPercent: m?.avg_view_pct != null ? round(Number(m.avg_view_pct), 1) : null,
      shares: m?.shares ?? null,
    };
  });

  const { data: daily } = accountIds.length
    ? await admin
        .from("account_daily_metrics")
        .select("platform_account_id, day, views, engaged_views, subscribers_gained, subscribers_lost, followers")
        .in("platform_account_id", accountIds)
        .gte("day", start.toISOString().slice(0, 10))
        .lt("day", end.toISOString().slice(0, 10))
    : { data: [] };
  const totals = (accounts ?? []).map((a) => {
    const rows = (daily ?? []).filter((d) => d.platform_account_id === a.id);
    const sum = (k: "views" | "engaged_views" | "subscribers_gained" | "subscribers_lost") => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
    return {
      platform: a.platform,
      account: a.handle,
      views: sum("views"),
      engagedViews: sum("engaged_views"),
      subscribersNet: sum("subscribers_gained") - sum("subscribers_lost"),
      publishedCount: ownVideos.filter((v) => v.platform === a.platform).length,
    };
  });

  const { data: tracked } = await admin.from("tracked_sources").select("channel_id").eq("brand_id", brandId).eq("active", true);
  const channelIds = (tracked ?? []).map((t) => t.channel_id);
  const { data: nicheVideos } = channelIds.length
    ? await admin
        .from("videos")
        .select("id, title, platform, view_era")
        .in("channel_id", channelIds.slice(0, 200))
        .gte("published_at", new Date(start.getTime() - 14 * 86_400_000).toISOString())
        .limit(2000)
    : { data: [] as { id: string; title: string; platform: string; view_era: string | null }[] };
  const nicheEligible = (nicheVideos ?? []).filter((v) => v.platform !== "youtube" || v.view_era === "post_2026_08_24");
  const nicheScores = await primaryScores(nicheEligible.map((v) => v.id));
  const nicheOutliers = nicheEligible
    .map((v) => ({ title: v.title, platform: v.platform, score: round(nicheScores.get(v.id)?.score ?? null) }))
    .filter((v) => (v.score ?? 0) >= 3)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 8);

  const { data: opps } = await admin
    .from("topic_opportunities")
    .select("score, platform, topic_clusters(label)")
    .eq("brand_id", brandId)
    .eq("status", "open")
    .order("score", { ascending: false })
    .limit(5);
  const opportunities = (opps ?? []).map((o) => ({
    label: (o.topic_clusters as unknown as { label: string } | null)?.label ?? "",
    platform: o.platform,
    score: round(o.score),
  }));

  const { data: rules } = await admin
    .from("learned_rules")
    .select("statement, status, blended_effect, updated_at")
    .eq("brand_id", brandId)
    .gte("updated_at", start.toISOString())
    .limit(20);

  return {
    period: { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) },
    totals,
    ownVideos,
    nicheOutliers,
    opportunities,
    rulesUpdated: (rules ?? []).map((r) => ({ statement: r.statement, status: r.status, effect: formatEffect(r.blended_effect) })),
  };
}

export function reportToMarkdown(out: ReportOutput): string {
  const items = (list: ReportOutput["worked"]) =>
    list.length ? list.map((i) => `- ${i.text}${i.evidence.length ? ` _(preuves : ${i.evidence.join(" ; ")})_` : ""}`).join("\n") : "- Rien de notable.";
  return [
    `# ${out.title}`,
    out.summary,
    "## Ce qui a marché",
    items(out.worked),
    "## Ce qui n'a pas marché",
    items(out.didntWork),
    "## Expériences proposées",
    out.experiments.length
      ? out.experiments.map((e) => `- **${e.hypothesis}** — variable : ${e.variable} ; variantes : ${e.variants.join(" / ")} ; critère : ${e.successCriterion}`).join("\n")
      : "- Aucune.",
    "## Sujets à traiter",
    out.topics.length ? out.topics.map((t) => `- **${t.label}** : ${t.reason}`).join("\n") : "- Aucun.",
    "## Cadence",
    out.cadenceAdvice || "—",
    "## Croisement des plateformes",
    out.crossPlatform.length ? out.crossPlatform.map((c) => `- ${c.content} : de ${c.from} vers ${c.to} — accroche : ${c.hookIdea}`).join("\n") : "- Aucun.",
  ].join("\n\n");
}

function dataOnlyMarkdown(kind: string, data: Awaited<ReturnType<typeof reportData>>): string {
  const lines = [`# Bilan ${kind === "weekly" ? "hebdomadaire" : "mensuel"} du ${data.period.start} au ${data.period.end}`, "_Rédaction automatique indisponible (clé Claude absente) : données brutes._"];
  lines.push("## Comptes", ...data.totals.map((t) => `- ${t.platform} ${t.account ?? ""} : ${t.views} vues, ${t.publishedCount} publications, abonnés nets ${t.subscribersNet}`));
  lines.push("## Vos publications", ...(data.ownVideos.length ? data.ownVideos.map((v) => `- ${v.title} (${v.platform}) : score ${v.score ?? "n/d"}`) : ["- Aucune."]));
  lines.push("## Surperformances de la niche", ...(data.nicheOutliers.length ? data.nicheOutliers.map((v) => `- ${v.title} (${v.platform}) : ${v.score}×`) : ["- Aucune."]));
  return lines.join("\n\n");
}

/**
 * Generates a weekly or monthly report. Numbers cited by the AI are checked
 * against the computed data; one rewrite is requested if some do not match,
 * and the remaining ones are flagged in `verification`.
 */
export async function generateReport(brandId: string, kind: "weekly" | "monthly") {
  const admin = createAdminClient();
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - (kind === "weekly" ? 7 : 30) * 86_400_000);
  const data = await reportData(brandId, start, end);
  const allowed = [start.getUTCFullYear(), end.getUTCFullYear(), 7, 30, start.getUTCDate(), end.getUTCDate(), start.getUTCMonth() + 1, end.getUTCMonth() + 1];

  let content: string;
  let verification: Record<string, unknown>;
  if (!hasEnv("ANTHROPIC_API_KEY")) {
    content = dataOnlyMarkdown(kind, data);
    verification = { ok: true, unverified: [], checked: 0, mode: "data_only" };
  } else {
    const ctx = await getBrandContext(brandId);
    const key = kind === "weekly" ? "report.weekly" : "report.monthly";
    const vars = {
      brandName: ctx.brand.name,
      niche: ctx.brand.nicheDescription || "(non renseignée)",
      platformKnowledge: ctx.platformKnowledge,
      rules: rulesToPrompt(ctx.rules.slice(0, 30)),
      data,
      correction: "",
    };
    let out = (await runPrompt(key, vars, { module: "reports", brandId })).output;
    content = reportToMarkdown(out);
    let check = verifyNumbers(content, data, allowed);
    if (!check.ok) {
      out = (
        await runPrompt(
          key,
          { ...vars, correction: `Ta version précédente citait des nombres absents des données : ${check.unverified.join(", ")}. Retire-les ou remplace-les par les valeurs exactes des données.` },
          { module: "reports", brandId },
        )
      ).output;
      content = reportToMarkdown(out);
      check = verifyNumbers(content, data, allowed);
    }
    verification = { ...check, mode: "ai" };
  }
  const { data: row, error } = await admin
    .from("reports")
    .insert({
      brand_id: brandId,
      kind,
      period_start: data.period.start,
      period_end: data.period.end,
      content_md: content,
      data: asJson(data),
      verification: asJson(verification),
    })
    .select("id")
    .single();
  if (error) throw new Error(`Enregistrement du bilan : ${error.message}`);
  return { id: row.id, verification };
}
