import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { traitsFromFeatures, traitScope, traitLabel, type FeatureSheet } from "@/core/analytics/traits";
import { computeTraitLifts, liftConfidence, type LiftVideo } from "@/core/analytics/lift";
import { blendEffects, evaluateRuleStatus, formatEffect, type RuleStatus } from "@/core/analytics/blending";
import { parseBrandSettings } from "@/core/brands/settings";
import { chunk } from "@/core/platforms/http";
import { primaryScores } from "./scores";

export type LiftSample = LiftVideo & { platform: string; format: string };

/** Latest feature sheet of each video. */
export async function latestFeatures(videoIds: string[]): Promise<Map<string, FeatureSheet>> {
  const admin = createAdminClient();
  const out = new Map<string, FeatureSheet>();
  for (const part of chunk(videoIds, 200)) {
    const { data } = await admin.from("video_features").select("video_id, features, created_at").in("video_id", part).order("created_at");
    for (const r of data ?? []) out.set(r.video_id, r.features as FeatureSheet);
  }
  return out;
}

/**
 * Niche sample of a brand: videos of its active tracked channels with a
 * score and a feature sheet. YouTube videos before 24 Aug 2026 are excluded
 * (never mixed with the new view definition).
 */
export async function nicheSample(brandId: string, sinceDays = 365): Promise<LiftSample[]> {
  const admin = createAdminClient();
  const { data: tracked } = await admin.from("tracked_sources").select("channel_id").eq("brand_id", brandId).eq("active", true);
  const channelIds = (tracked ?? []).map((t) => t.channel_id);
  if (channelIds.length === 0) return [];
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const videos: { id: string; channel_id: string; platform: string; format: string; view_era: string | null }[] = [];
  for (const part of chunk(channelIds, 100)) {
    const { data } = await admin
      .from("videos")
      .select("id, channel_id, platform, format, view_era")
      .in("channel_id", part)
      .gte("published_at", since)
      .limit(5000);
    videos.push(...(data ?? []));
  }
  const eligible = videos.filter((v) => v.platform !== "youtube" || v.view_era === "post_2026_08_24");
  return buildSample(eligible);
}

async function buildSample(videos: { id: string; channel_id: string; platform: string; format: string }[]): Promise<LiftSample[]> {
  const ids = videos.map((v) => v.id);
  const [scores, features] = await Promise.all([primaryScores(ids), latestFeatures(ids)]);
  return videos
    .filter((v) => scores.has(v.id) && features.has(v.id))
    .map((v) => ({
      videoId: v.id,
      channelId: v.channel_id,
      platform: v.platform,
      format: v.format,
      score: scores.get(v.id)!.score,
      traits: traitsFromFeatures(features.get(v.id)!),
    }));
}

/** Own sample: the brand's own videos (YouTube: new view era only). */
export async function ownSample(brandId: string): Promise<LiftSample[]> {
  const admin = createAdminClient();
  const { data: accounts } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).neq("status", "disconnected");
  const ids = (accounts ?? []).map((a) => a.id);
  if (ids.length === 0) return [];
  const { data } = await admin
    .from("videos")
    .select("id, channel_id, platform, format, view_era")
    .in("platform_account_id", ids)
    .limit(3000);
  return buildSample((data ?? []).filter((v) => v.platform !== "youtube" || v.view_era === "post_2026_08_24"));
}

function statement(trait: string, effect: number, channels: number, platform: string): string {
  const where = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok" }[platform] ?? platform;
  return `${where} : les vidéos avec « ${traitLabel(trait)} » sont ${effect >= 0 ? "plus" : "moins"} souvent parmi les surperformances (${formatEffect(effect)}, ${channels} chaînes).`;
}

type RuleRow = { id: string; trait_key: string | null; platform: string | null; status: string; own_effect: number | null; own_n: number; niche_effect: number | null; source: string; scope: string; format: string | null };

async function existingRules(brandId: string): Promise<RuleRow[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("learned_rules")
    .select("id, trait_key, platform, status, own_effect, own_n, niche_effect, source, scope, format")
    .eq("brand_id", brandId)
    .not("trait_key", "is", null);
  return (data ?? []) as RuleRow[];
}

/** Weekly niche lift → learned rules (hypotheses), per platform. */
export async function computeNicheLift(brandId: string) {
  const admin = createAdminClient();
  const sample = await nicheSample(brandId);
  const rules = await existingRules(brandId);
  const { data: brand } = await admin.from("brands").select("settings").eq("id", brandId).single();
  const k = parseBrandSettings(brand?.settings).k;
  let written = 0;
  for (const platform of new Set(sample.map((s) => s.platform))) {
    const lifts = computeTraitLifts(sample.filter((s) => s.platform === platform));
    for (const l of lifts) {
      if (Math.abs(l.logLift) < Math.log(1.15)) continue; // ignore negligible effects
      const scope = traitScope(l.trait);
      const existing = rules.find((r) => r.trait_key === l.trait && (r.platform ?? "") === platform && r.scope === scope && !r.format);
      const row = {
        brand_id: brandId,
        platform,
        format: null,
        scope,
        trait_key: l.trait,
        statement: statement(l.trait, l.logLift, l.channels, platform),
        metric: "outlier_score",
        niche_effect: l.logLift,
        niche_n: l.videos,
        niche_channels: l.channels,
        blended_effect: blendEffects({ nicheEffect: l.logLift, ownEffect: existing?.own_effect ?? null, ownN: existing?.own_n ?? 0, k }),
        ci_low: l.ciLow,
        ci_high: l.ciHigh,
        confidence: liftConfidence(l),
        evidence: asJson({ videoIds: l.evidenceVideoIds.slice(0, 12), strongVideos: l.strongVideos }),
      };
      if (existing) {
        await admin.from("learned_rules").update(row).eq("id", existing.id);
      } else {
        await admin.from("learned_rules").insert({ ...row, status: "hypothesis", source: "niche" });
      }
      written++;
    }
  }
  return { sample: sample.length, rules: written };
}

/** Own-data effect of each trait; blends with niche and updates statuses. */
export async function computeOwnLift(brandId: string) {
  const admin = createAdminClient();
  const sample = await ownSample(brandId);
  const rules = await existingRules(brandId);
  const { data: brand } = await admin.from("brands").select("settings").eq("id", brandId).single();
  const k = parseBrandSettings(brand?.settings).k;
  let updated = 0;
  for (const platform of new Set(sample.map((s) => s.platform))) {
    const own = sample.filter((s) => s.platform === platform);
    const lifts = computeTraitLifts(own, { minChannels: 1, minVideos: 6, strongScore: 1.5, weakScore: 0.8, topShare: 0.25 });
    for (const l of lifts) {
      const rule = rules.find((r) => r.trait_key === l.trait && (r.platform ?? "") === platform);
      const blended = blendEffects({ nicheEffect: rule?.niche_effect ?? null, ownEffect: l.logLift, ownN: l.videos, k });
      if (rule) {
        const status = evaluateRuleStatus({ current: rule.status as RuleStatus, ownEffect: l.logLift, ownN: l.videos, nicheEffect: rule.niche_effect });
        await admin.from("learned_rules").update({ own_effect: l.logLift, own_n: l.videos, blended_effect: blended, status }).eq("id", rule.id);
        updated++;
      } else if (Math.abs(l.logLift) >= Math.log(1.2) && l.videos >= 10) {
        await admin.from("learned_rules").insert({
          brand_id: brandId,
          platform,
          scope: traitScope(l.trait),
          trait_key: l.trait,
          statement: `Sur vos vidéos ${platform} : « ${traitLabel(l.trait)} » ${formatEffect(l.logLift)} de surperformance (${l.videos} vidéos).`,
          metric: "outlier_score",
          own_effect: l.logLift,
          own_n: l.videos,
          blended_effect: blended,
          ci_low: l.ciLow,
          ci_high: l.ciHigh,
          confidence: l.videos >= 20 ? "medium" : "low",
          status: "hypothesis",
          source: "own",
          evidence: asJson({ videoIds: l.evidenceVideoIds.slice(0, 12) }),
        });
        updated++;
      }
    }
  }
  return { sample: sample.length, updated };
}
