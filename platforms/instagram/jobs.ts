import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { createAdminClient } from "@/core/db/admin";
import { getAccountRef, upsertSourceChannel, withAccount } from "@/core/platforms/accounts";
import { ingestVideos } from "@/core/videos/ingest";
import { saveDailyAccountMetrics, saveOwnMetrics } from "@/core/videos/own-metrics";
import { graphGet, instagramAdapter } from "./adapter";

/** Any active Instagram account usable for Business Discovery, preferring the tracking brands. */
async function discoveryAccount(channelId: string) {
  const admin = createAdminClient();
  const { data: brands } = await admin.from("tracked_sources").select("brand_id").eq("channel_id", channelId).eq("active", true);
  const brandIds = (brands ?? []).map((b) => b.brand_id);
  const { data: accounts } = await admin
    .from("platform_accounts")
    .select("id, brand_id")
    .eq("platform", "instagram")
    .eq("status", "active")
    .in("brand_id", brandIds.length ? brandIds : ["00000000-0000-0000-0000-000000000000"]);
  const acc = accounts?.[0];
  if (!acc) throw new PermanentJobError("Aucun compte Instagram connecté dans les marques qui suivent ce compte.");
  return getAccountRef(acc.id);
}

/**
 * Collects a tracked Instagram account through Business Discovery. One call
 * returns its 50 latest media with their counters: it is also the snapshot.
 */
const collectChannel: JobHandler = async (payload, { admin }) => {
  const channelId = String(payload.channelId ?? "");
  const { data: channel } = await admin.from("source_channels").select("*").eq("id", channelId).maybeSingle();
  if (!channel) throw new PermanentJobError("Compte introuvable");
  if (!payload.force && channel.last_collected_at && Date.now() - new Date(channel.last_collected_at).getTime() < 6 * 3_600_000) {
    return { result: asJson({ skipped: "collecté récemment" }) };
  }
  const account = await discoveryAccount(channelId);
  const items = await instagramAdapter.listTrackedContent!(
    { externalId: channel.external_id, handle: channel.handle, displayName: channel.display_name, avatarUrl: null, followerCount: null, mediaCount: null },
    account,
  );
  const map = await ingestVideos(channelId, "instagram", items, { sourceType: "tracked" });
  await admin.from("source_channels").update({ last_collected_at: new Date().toISOString(), collect_error: null }).eq("id", channelId);
  const { enqueueJob } = await import("@/core/jobs/queue");
  await enqueueJob("videos.enrich", {}, { dedupeKey: "videos.enrich" });
  await enqueueJob("scores.compute", { channelId }, { dedupeKey: `scores.compute:${channelId}` });
  return { result: asJson({ media: map.size }) };
};

/** Snapshots of Instagram videos: tracked ones via their channel, own ones via insights. */
const snapshots: JobHandler = async (payload, { admin }) => {
  const videoIds = (payload.videoIds as string[] | undefined) ?? [];
  const { data: videos } = await admin.from("videos").select("id, channel_id, source_type, platform_account_id").in("id", videoIds);
  const { enqueueJob } = await import("@/core/jobs/queue");
  const tracked = new Set((videos ?? []).filter((v) => v.source_type === "tracked").map((v) => v.channel_id));
  for (const channelId of tracked) {
    await enqueueJob("instagram.collect_channel", { channelId, force: true }, { dedupeKey: `instagram.collect_channel:${channelId}` });
  }
  const accounts = new Set((videos ?? []).filter((v) => v.source_type === "own" && v.platform_account_id).map((v) => v.platform_account_id!));
  for (const id of accounts) {
    await enqueueJob("instagram.sync_account", { platformAccountId: id }, { dedupeKey: `instagram.sync_account:${id}` });
  }
};

const syncAccount: JobHandler = async (payload, { admin }) => {
  const platformAccountId = String(payload.platformAccountId ?? "");
  return withAccount(platformAccountId, async (ref) => {
    if (!ref.channelId) throw new PermanentJobError("Compte sans profil associé");
    const profile = await graphGet<{ followers_count?: number; media_count?: number; username?: string }>(
      ref.externalId,
      { fields: "followers_count,media_count,username" },
      ref.accessToken,
    );
    await upsertSourceChannel("instagram", {
      externalId: ref.externalId,
      handle: profile.username ?? null,
      displayName: null,
      avatarUrl: null,
      followerCount: profile.followers_count ?? null,
      mediaCount: profile.media_count ?? null,
    });
    const items = await instagramAdapter.listOwnContent(ref, { max: 100 });
    const map = await ingestVideos(ref.channelId, "instagram", items, { sourceType: "own", platformAccountId });
    // Insights for media of the last 90 days (1 call each).
    const recent = items
      .filter((i) => map.has(i.externalId) && Date.now() - new Date(i.publishedAt).getTime() < 90 * 86_400_000)
      .map((i) => ({ id: map.get(i.externalId)!, externalId: i.externalId, publishedAt: i.publishedAt }));
    const metrics = await instagramAdapter.getOwnMetrics(ref, recent.map((r) => r.externalId));
    await saveOwnMetrics(ref.brandId, recent, metrics);
    await saveDailyAccountMetrics(ref.brandId, platformAccountId, [
      { day: new Date().toISOString().slice(0, 10), followers: profile.followers_count ?? null },
    ]);
    await admin.from("platform_accounts").update({ last_synced_at: new Date().toISOString() }).eq("id", platformAccountId);
    const { enqueueJob } = await import("@/core/jobs/queue");
    await enqueueJob("videos.enrich", {}, { dedupeKey: "videos.enrich" });
    await enqueueJob("scores.compute", { channelId: ref.channelId }, { dedupeKey: `scores.compute:${ref.channelId}` });
    return { result: asJson({ media: items.length, insights: metrics.size }) };
  });
};

const handlers: Record<string, JobHandler> = {
  "instagram.collect_channel": collectChannel,
  "instagram.snapshots": snapshots,
  "instagram.sync_account": syncAccount,
};

export default handlers;
