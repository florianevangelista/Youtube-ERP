import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/core/db/admin";
import { asJson, parseVector, toVectorLiteral } from "@/core/db/helpers";
import { hasEnv } from "@/core/config/env";
import { assignToClusters, mergeClusters, type Cluster } from "@/core/analytics/clustering";
import { cosine } from "@/core/analytics/vector";
import {
  adequacy,
  freshness,
  novelty,
  normalizeStrengths,
  opportunityScore,
  rawStrength,
  saturation,
  type ClusterVideo,
} from "@/core/analytics/opportunity";
import { traitsFromFeatures, traitLabel } from "@/core/analytics/traits";
import { parseBrandSettings } from "@/core/brands/settings";
import { chunk } from "@/core/platforms/http";
import { runPrompt } from "@/core/llm/run-prompt";
import { latestFeatures } from "./lift";
import { primaryScores } from "./scores";

async function topicVectors(videoIds: string[]): Promise<Map<string, number[]>> {
  const admin = createAdminClient();
  const out = new Map<string, number[]>();
  for (const part of chunk(videoIds, 200)) {
    const { data } = await admin
      .from("embeddings")
      .select("entity_id, vector")
      .eq("entity_type", "video")
      .eq("kind", "topic")
      .in("entity_id", part);
    for (const r of data ?? []) {
      const v = parseVector(r.vector);
      if (v) out.set(r.entity_id, v);
    }
  }
  return out;
}

/**
 * Weekly topic watch of a brand: clusters the niche videos of the window by
 * topic, labels new clusters, then scores opportunities per platform.
 */
export async function refreshTopics(brandId: string) {
  const admin = createAdminClient();
  const runStart = new Date().toISOString();
  const { data: brand } = await admin.from("brands").select("settings, niche_embedding, name").eq("id", brandId).single();
  const settings = parseBrandSettings(brand?.settings);
  const { windowDays, clusterThreshold, halfLifeDays, weights } = settings.watch;

  const { data: tracked } = await admin.from("tracked_sources").select("channel_id").eq("brand_id", brandId).eq("active", true);
  const channelIds = (tracked ?? []).map((t) => t.channel_id);
  const since = new Date(Date.now() - windowDays * 86_400_000).toISOString();
  const videos: { id: string; channel_id: string; platform: string; format: string; published_at: string; title: string; view_era: string | null }[] = [];
  for (const part of chunk(channelIds, 100)) {
    const { data } = await admin
      .from("videos")
      .select("id, channel_id, platform, format, published_at, title, view_era")
      .in("channel_id", part)
      .gte("published_at", since)
      .limit(5000);
    videos.push(...(data ?? []));
  }
  // YouTube: only the new view era in a comparison base.
  const eligible = videos.filter((v) => v.platform !== "youtube" || v.view_era === "post_2026_08_24");
  const vectors = await topicVectors(eligible.map((v) => v.id));

  // Existing clusters
  const { data: existingRows } = await admin.from("topic_clusters").select("id, centroid, label, ignored_at").eq("brand_id", brandId);
  const existing: Cluster[] = (existingRows ?? [])
    .map((c) => ({ id: c.id, centroid: parseVector(c.centroid) ?? [], members: [] }))
    .filter((c) => c.centroid.length > 0);
  const assigned = assignToClusters(
    eligible.filter((v) => vectors.has(v.id)).map((v) => ({ id: v.id, vector: vectors.get(v.id)! })),
    existing,
    { threshold: clusterThreshold, newId: () => randomUUID() },
  );
  const { clusters, merged } = mergeClusters(assigned, Math.min(0.95, clusterThreshold + 0.08));
  const knownIds = new Set(existing.map((c) => c.id));

  // Persist clusters
  for (const c of clusters) {
    const row = { id: c.id, brand_id: brandId, centroid: toVectorLiteral(c.centroid), size: c.members.length };
    if (knownIds.has(c.id)) await admin.from("topic_clusters").update(row).eq("id", c.id);
    else await admin.from("topic_clusters").insert(row);
  }
  for (const [from] of merged) if (knownIds.has(from)) await admin.from("topic_clusters").delete().eq("id", from);
  await admin.from("video_topics").delete().eq("brand_id", brandId);
  const topicRows = clusters.flatMap((c) => c.members.map((m) => ({ brand_id: brandId, video_id: m.id, cluster_id: c.id, similarity: m.similarity })));
  for (const part of chunk(topicRows, 500)) await admin.from("video_topics").insert(part);

  // Scores and features of the cluster videos
  const scores = await primaryScores(eligible.map((v) => v.id));
  const features = await latestFeatures(eligible.map((v) => v.id));
  const byId = new Map(eligible.map((v) => [v.id, v]));
  const ignored = new Set((existingRows ?? []).filter((c) => c.ignored_at).map((c) => c.id));
  const labels = new Map((existingRows ?? []).map((c) => [c.id, c.label]));

  // Label clusters without label (Claude, cheap tier), only those with a strong video.
  if (hasEnv("ANTHROPIC_API_KEY")) {
    for (const c of clusters) {
      if (labels.get(c.id)) continue;
      const hasStrong = c.members.some((m) => (scores.get(m.id)?.score ?? 0) >= 2);
      if (!hasStrong && c.members.length < 3) continue;
      const titles = c.members.slice(0, 12).map((m) => byId.get(m.id)?.title).filter(Boolean);
      try {
        const res = await runPrompt("topics.label", { titles: titles.join("\n") }, { module: "watch", brandId });
        labels.set(c.id, res.output.label);
        await admin.from("topic_clusters").update({ label: res.output.label }).eq("id", c.id);
      } catch {
        // label stays empty; shown with the first title
      }
    }
  }

  // Own content for adequacy and novelty
  const { data: accounts } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).neq("status", "disconnected");
  const accountIds = (accounts ?? []).map((a) => a.id);
  const { data: ownVideos } = accountIds.length
    ? await admin.from("videos").select("id, published_at").in("platform_account_id", accountIds).limit(2000)
    : { data: [] as { id: string; published_at: string }[] };
  const ownIds = (ownVideos ?? []).map((v) => v.id);
  const ownVectors = await topicVectors(ownIds);
  const ownScores = await primaryScores(ownIds);
  const ownWinners = ownIds.filter((id) => (ownScores.get(id)?.score ?? 0) >= 1.5 && ownVectors.has(id));
  const recentOwn = (ownVideos ?? []).filter((v) => Date.now() - new Date(v.published_at).getTime() < 90 * 86_400_000 && ownVectors.has(v.id));
  const { data: contentEmb } = await admin
    .from("embeddings")
    .select("vector")
    .eq("brand_id", brandId)
    .eq("entity_type", "content_item")
    .eq("kind", "topic")
    .gte("created_at", new Date(Date.now() - 90 * 86_400_000).toISOString());
  const recentVectors = [...recentOwn.map((v) => ownVectors.get(v.id)!), ...(contentEmb ?? []).map((e) => parseVector(e.vector) ?? []).filter((v) => v.length)];
  const niche = parseVector(brand?.niche_embedding);

  // Per platform: raw strength normalized among the brand's clusters.
  const now = Date.now();
  let written = 0;
  const strongAlerts: { clusterId: string; platform: string; score: number }[] = [];
  for (const platform of new Set(eligible.map((v) => v.platform))) {
    const perCluster = clusters
      .filter((c) => !ignored.has(c.id))
      .map((c) => {
        const vids: ClusterVideo[] = c.members
          .map((m) => byId.get(m.id))
          .filter((v): v is NonNullable<typeof v> => Boolean(v) && v!.platform === platform)
          .map((v) => {
            const s = scores.get(v.id);
            return {
              videoId: v.id,
              channelId: v.channel_id,
              score: s?.score ?? null,
              percentileInClass: s?.percentile ?? null,
              ageDays: (now - new Date(v.published_at).getTime()) / 86_400_000,
              velocityScore: s?.velocity ?? null,
            };
          });
        return { cluster: c, vids };
      })
      .filter((x) => x.vids.length > 0);
    const raws = perCluster.map((x) => rawStrength(x.vids));
    const norm = normalizeStrengths(raws);

    for (let i = 0; i < perCluster.length; i++) {
      const { cluster, vids } = perCluster[i]!;
      if (raws[i]! <= 0) continue;
      const nicheSim = niche ? cosine(cluster.centroid, niche) : null;
      const winnersSim = ownWinners.length ? Math.max(...ownWinners.map((id) => cosine(cluster.centroid, ownVectors.get(id)!))) : null;
      const noveltySim = recentVectors.length ? Math.max(...recentVectors.map((v) => cosine(cluster.centroid, v))) : null;
      const components = {
        F: norm[i]!,
        R: freshness(vids, halfLifeDays),
        A: adequacy({ nicheSimilarity: nicheSim, ownWinnersSimilarity: winnersSim, ownPublished: ownIds.length, k: settings.k }),
        Sat: saturation(vids),
        N: novelty(noveltySim),
      };
      const score = opportunityScore(components, weights);
      const strong = vids.filter((v) => (v.score ?? 0) >= 2).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
      // Common traits of strong videos (share ≥ 60 %).
      const traitCount = new Map<string, number>();
      for (const v of strong) {
        const f = features.get(v.videoId);
        if (!f) continue;
        for (const [k, present] of Object.entries(traitsFromFeatures(f))) if (present) traitCount.set(k, (traitCount.get(k) ?? 0) + 1);
      }
      const common = [...traitCount]
        .filter(([, n]) => strong.length >= 2 && n / strong.length >= 0.6)
        .map(([k, n]) => ({ trait: k, label: traitLabel(k), share: n / strong.length }));
      const formats = [...new Set(strong.map((v) => byId.get(v.videoId)!.format))];
      const { error } = await admin.from("topic_opportunities").upsert(
        {
          brand_id: brandId,
          cluster_id: cluster.id,
          platform,
          score,
          components: asJson({ ...components, raw: raws[i], nicheSimilarity: nicheSim, strongCount: strong.length, channels: new Set(strong.map((s) => s.channelId)).size }),
          evidence_video_ids: strong.slice(0, 8).map((v) => v.videoId),
          common_traits: asJson(common),
          suggested_formats: formats,
          computed_at: new Date().toISOString(),
        },
        { onConflict: "brand_id,cluster_id,platform" },
      );
      if (error) throw new Error(`Enregistrement des opportunités : ${error.message}`);
      await admin
        .from("topic_opportunities")
        .update({ status: "open" })
        .eq("brand_id", brandId)
        .eq("cluster_id", cluster.id)
        .eq("platform", platform)
        .eq("status", "stale");
      written++;
      if (score >= 0.6) strongAlerts.push({ clusterId: cluster.id, platform, score });
    }
  }
  // Opportunities of vanished clusters become stale
  await admin
    .from("topic_opportunities")
    .update({ status: "stale" })
    .eq("brand_id", brandId)
    .eq("status", "open")
    .lt("computed_at", runStart);

  for (const a of strongAlerts) {
    await admin.from("alerts").upsert(
      {
        brand_id: brandId,
        kind: "strong_opportunity",
        title: `Sujet porteur : ${labels.get(a.clusterId) || "nouveau sujet"} (${a.platform})`,
        body: `Score d'opportunité ${a.score.toFixed(2)}.`,
        payload: asJson(a),
        dedupe_key: `strong_opportunity:${brandId}:${a.clusterId}:${a.platform}`,
        resolved_at: null,
      },
      { onConflict: "dedupe_key" },
    );
  }
  return { videos: eligible.length, clusters: clusters.length, opportunities: written };
}
