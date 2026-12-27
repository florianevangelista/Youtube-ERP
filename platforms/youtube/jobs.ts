import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { withAccount, upsertSourceChannel } from "@/core/platforms/accounts";
import { ingestVideos, recordSnapshots } from "@/core/videos/ingest";
import { saveDailyAccountMetrics, saveOwnMetrics, saveRetention } from "@/core/videos/own-metrics";
import { dataApi, type YtChannel } from "./api";
import { fetchDailyChannelMetrics, fetchVideos, listUploads, videoToItem, youtubeAdapter } from "./adapter";

const COLLECT_MIN_INTERVAL_H = 20;

/**
 * Collects the new uploads of a tracked channel. One job per channel
 * (dedupe key), whatever the number of brands tracking it: quota is spent
 * once.
 */
const collectChannel: JobHandler = async (payload, { admin }) => {
  const channelId = String(payload.channelId ?? "");
  const { data: channel } = await admin.from("source_channels").select("*").eq("id", channelId).maybeSingle();
  if (!channel) throw new PermanentJobError("Chaîne introuvable");
  if (
    !payload.force &&
    channel.last_collected_at &&
    Date.now() - new Date(channel.last_collected_at).getTime() < COLLECT_MIN_INTERVAL_H * 3_600_000
  ) {
    return { result: asJson({ skipped: "collectée récemment" }) };
  }
  // Refresh channel stats (size class) — 1 unit.
  const ch = await dataApi<{ items?: YtChannel[] }>("channels", { part: "snippet,statistics,contentDetails", id: channel.external_id });
  const info = ch.items?.[0];
  if (!info) {
    await admin.from("source_channels").update({ collect_error: "Chaîne introuvable sur YouTube" }).eq("id", channelId);
    throw new PermanentJobError("Chaîne introuvable sur YouTube");
  }
  await upsertSourceChannel("youtube", {
    externalId: info.id,
    handle: info.snippet?.customUrl ?? null,
    displayName: info.snippet?.title ?? null,
    avatarUrl: info.snippet?.thumbnails?.medium?.url ?? null,
    followerCount: info.statistics?.hiddenSubscriberCount ? null : Number(info.statistics?.subscriberCount ?? 0),
    mediaCount: Number(info.statistics?.videoCount ?? 0),
    uploadsPlaylistId: info.contentDetails?.relatedPlaylists?.uploads ?? null,
  });

  const { data: known } = await admin
    .from("videos")
    .select("external_id")
    .eq("channel_id", channelId)
    .order("published_at", { ascending: false })
    .limit(300);
  const knownIds = new Set((known ?? []).map((k) => k.external_id));
  const playlist = info.contentDetails?.relatedPlaylists?.uploads ?? `UU${channel.external_id.slice(2)}`;
  // First collection: 2 pages (≈100 videos) to build the comparison base.
  const ids = await listUploads(playlist, { maxPages: knownIds.size < 30 ? 2 : 1, stopAt: knownIds });
  const items = (await fetchVideos(ids)).map(videoToItem);
  const map = await ingestVideos(channelId, "youtube", items, { sourceType: "tracked" });
  await admin
    .from("source_channels")
    .update({ last_collected_at: new Date().toISOString(), collect_error: null })
    .eq("id", channelId);
  if (map.size > 0) {
    // Enrichment (features + embeddings) and scores for the new videos.
    const { enqueueJob } = await import("@/core/jobs/queue");
    await enqueueJob("videos.enrich", {}, { dedupeKey: "videos.enrich" });
    await enqueueJob("scores.compute", { channelId }, { dedupeKey: `scores.compute:${channelId}` });
  }
  return { result: asJson({ newVideos: map.size }) };
};

/** Captures public stats for due videos (50 per call, 1 unit). */
const snapshots: JobHandler = async (payload, { admin }) => {
  const videoIds = (payload.videoIds as string[] | undefined) ?? [];
  if (videoIds.length === 0) return;
  const { data: videos } = await admin
    .from("videos")
    .select("id, external_id, published_at, source_type, channel_id")
    .in("id", videoIds);
  const list = videos ?? [];
  const stats = await youtubeAdapter.getPublicStats!(list.map((v) => v.external_id));
  const inputs = list
    .filter((v) => stats.has(v.external_id))
    .map((v) => ({ videoId: v.id, publishedAt: new Date(v.published_at), isOwn: v.source_type === "own", stats: stats.get(v.external_id)! }));
  await recordSnapshots(inputs);
  // Deleted / private videos: stop capturing them.
  const missing = list.filter((v) => !stats.has(v.external_id)).map((v) => v.id);
  if (missing.length) await admin.from("videos").update({ next_snapshot_at: null }).in("id", missing);
  const { enqueueJob } = await import("@/core/jobs/queue");
  for (const channelId of new Set(list.map((v) => v.channel_id))) {
    await enqueueJob("scores.compute", { channelId }, { dedupeKey: `scores.compute:${channelId}`, runAfter: new Date(Date.now() + 10 * 60_000) });
  }
  return { result: asJson({ captured: inputs.length, missing: missing.length }) };
};

/** Syncs a brand's own channel: content, metrics, retention, daily stats. */
const syncAccount: JobHandler = async (payload, { admin }) => {
  const platformAccountId = String(payload.platformAccountId ?? "");
  return withAccount(platformAccountId, async (ref) => {
    if (!ref.channelId) throw new PermanentJobError("Compte sans chaîne associée");
    const items = await youtubeAdapter.listOwnContent(ref, { max: 200 });
    const map = await ingestVideos(ref.channelId, "youtube", items, { sourceType: "own", platformAccountId });
    const videos = items
      .filter((i) => map.has(i.externalId))
      .map((i) => ({ id: map.get(i.externalId)!, externalId: i.externalId, publishedAt: i.publishedAt }))
      .filter((v) => Date.now() - new Date(v.publishedAt).getTime() < 400 * 86_400_000);
    const metrics = await youtubeAdapter.getOwnMetrics(ref, videos.map((v) => v.externalId));
    await saveOwnMetrics(ref.brandId, videos, metrics);

    // Retention curves: videos older than 3 days without a curve, 10 per run.
    const { data: withCurve } = await admin
      .from("own_video_metrics")
      .select("video_id")
      .eq("kind", "lifetime")
      .not("retention_curve", "is", null)
      .in("video_id", videos.map((v) => v.id));
    const hasCurve = new Set((withCurve ?? []).map((r) => r.video_id));
    const todo = videos
      .filter((v) => !hasCurve.has(v.id) && Date.now() - new Date(v.publishedAt).getTime() > 3 * 86_400_000)
      .slice(0, 10);
    for (const v of todo) {
      const ret = await youtubeAdapter.getRetention!(ref, v.externalId);
      if (ret) await saveRetention(ref.brandId, v.id, ret);
    }

    const start = new Date(Date.now() - 35 * 86_400_000).toISOString().slice(0, 10);
    const daily = await fetchDailyChannelMetrics(ref.accessToken, start);
    await saveDailyAccountMetrics(ref.brandId, platformAccountId, daily);

    await admin.from("platform_accounts").update({ last_synced_at: new Date().toISOString(), status: "active", status_detail: null }).eq("id", platformAccountId).neq("status", "disconnected");
    const { enqueueJob } = await import("@/core/jobs/queue");
    await enqueueJob("videos.enrich", {}, { dedupeKey: "videos.enrich" });
    await enqueueJob("scores.compute", { channelId: ref.channelId }, { dedupeKey: `scores.compute:${ref.channelId}` });
    return { result: asJson({ videos: items.length, metrics: metrics.size, retention: todo.length }) };
  });
};

const handlers: Record<string, JobHandler> = {
  "youtube.collect_channel": collectChannel,
  "youtube.snapshots": snapshots,
  "youtube.sync_account": syncAccount,
};

export default handlers;
