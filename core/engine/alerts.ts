import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { parseBrandSettings } from "@/core/brands/settings";
import { chunk } from "@/core/platforms/http";
import { primaryScores } from "./scores";

/** Daily alerts of a brand: own videos above/below their norm, tracked outliers. */
export async function checkAlerts(brandId: string) {
  const admin = createAdminClient();
  const { data: brand } = await admin.from("brands").select("settings").eq("id", brandId).single();
  const t = parseBrandSettings(brand?.settings).alerts;
  let created = 0;

  const { data: accounts } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).neq("status", "disconnected");
  const accountIds = (accounts ?? []).map((a) => a.id);
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  if (accountIds.length) {
    const { data: own } = await admin
      .from("videos")
      .select("id, title, platform, published_at")
      .in("platform_account_id", accountIds)
      .gte("published_at", since30);
    const scores = await primaryScores((own ?? []).map((v) => v.id));
    for (const v of own ?? []) {
      const s = scores.get(v.id);
      if (!s) continue;
      const kind = s.score >= t.ownOutperform ? "own_outperform" : s.score <= t.ownUnderperform && s.agePoint !== "d1" ? "own_underperform" : null;
      if (!kind) continue;
      const { error } = await admin.from("alerts").insert({
        brand_id: brandId,
        kind,
        title: `${kind === "own_outperform" ? "Votre vidéo surperforme" : "Votre vidéo est sous sa norme"} : ${v.title.slice(0, 80)}`,
        body: `Score ${s.score.toFixed(1)}× la médiane de la chaîne (${s.agePoint}).`,
        payload: asJson({ videoId: v.id, score: s.score, agePoint: s.agePoint }),
        dedupe_key: `${kind}:${brandId}:${v.id}`,
      });
      if (!error) created++;
    }
  }

  const { data: tracked } = await admin.from("tracked_sources").select("channel_id").eq("brand_id", brandId).eq("active", true);
  const channelIds = (tracked ?? []).map((x) => x.channel_id);
  const since7 = new Date(Date.now() - 7 * 86_400_000).toISOString();
  for (const part of chunk(channelIds, 100)) {
    const { data: vids } = await admin
      .from("videos")
      .select("id, title, platform, view_era")
      .in("channel_id", part)
      .gte("published_at", since7);
    const eligible = (vids ?? []).filter((v) => v.platform !== "youtube" || v.view_era === "post_2026_08_24");
    const scores = await primaryScores(eligible.map((v) => v.id));
    for (const v of eligible) {
      const s = scores.get(v.id);
      if (!s || s.score < t.trackedOutlier) continue;
      const { error } = await admin.from("alerts").insert({
        brand_id: brandId,
        kind: "tracked_outlier",
        title: `Surperformance dans la niche : ${v.title.slice(0, 80)}`,
        body: `${s.score.toFixed(1)}× la médiane de sa chaîne (${s.agePoint}).`,
        payload: asJson({ videoId: v.id, score: s.score }),
        dedupe_key: `tracked_outlier:${brandId}:${v.id}`,
      });
      if (!error) created++;
    }
  }
  return { created };
}
