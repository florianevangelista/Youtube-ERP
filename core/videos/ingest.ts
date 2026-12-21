import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { ageHours, nextSnapshotAt } from "@/core/analytics/snapshot-schedule";
import { chunk } from "@/core/platforms/http";
import type { OwnContentItem, Platform, PublicStats } from "@/core/platforms/types";

export type IngestOptions = {
  sourceType: "own" | "tracked";
  platformAccountId?: string | null;
};

/**
 * Upserts videos of a channel in the shared catalog (unique platform +
 * external_id: a video followed by several brands exists once) and records a
 * snapshot when one is due. Returns external_id → video id.
 */
export async function ingestVideos(
  channelId: string,
  platform: Platform,
  items: OwnContentItem[],
  options: IngestOptions,
): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const ids = new Map<string, string>();
  if (items.length === 0) return ids;
  const now = new Date();

  for (const part of chunk(items, 100)) {
    const { data: existing } = await admin
      .from("videos")
      .select("id, external_id, source_type, next_snapshot_at, last_snapshot_at, published_at")
      .eq("platform", platform)
      .in(
        "external_id",
        part.map((i) => i.externalId),
      );
    const known = new Map((existing ?? []).map((e) => [e.external_id, e]));

    const rows = part.map((item) => {
      const prev = known.get(item.externalId);
      // An own video stays "own" even if another brand tracks the channel.
      const sourceType = prev?.source_type === "own" || options.sourceType === "own" ? "own" : "tracked";
      return {
        channel_id: channelId,
        platform,
        external_id: item.externalId,
        source_type: sourceType,
        ...(options.platformAccountId ? { platform_account_id: options.platformAccountId } : {}),
        title: item.title,
        description: item.description,
        published_at: item.publishedAt,
        duration_s: item.durationS,
        format: item.format,
        width: item.width,
        height: item.height,
        thumbnail_url: item.thumbnailUrl,
        permalink: item.permalink,
        raw: asJson(item.raw),
      };
    });
    const { data: upserted, error } = await admin
      .from("videos")
      .upsert(rows, { onConflict: "platform,external_id" })
      .select("id, external_id, source_type, published_at, last_snapshot_at, next_snapshot_at");
    if (error) throw new Error(`Enregistrement des vidéos : ${error.message}`);

    const stats = new Map(part.map((i) => [i.externalId, i.stats]));
    const due = (upserted ?? []).filter(
      (v) => !v.last_snapshot_at || !v.next_snapshot_at || new Date(v.next_snapshot_at) <= now,
    );
    await recordSnapshots(
      due.map((v) => ({
        videoId: v.id,
        publishedAt: new Date(v.published_at),
        isOwn: v.source_type === "own",
        stats: stats.get(v.external_id)!,
      })),
    );
    for (const v of upserted ?? []) ids.set(v.external_id, v.id);
  }
  return ids;
}

export type SnapshotInput = {
  videoId: string;
  publishedAt: Date;
  isOwn: boolean;
  stats: PublicStats & { engagedViews?: number | null };
};

/** Inserts snapshots and schedules the next capture of each video. */
export async function recordSnapshots(inputs: SnapshotInput[], at = new Date()) {
  if (inputs.length === 0) return;
  const admin = createAdminClient();
  const rows = inputs.map((s) => ({
    video_id: s.videoId,
    captured_at: at.toISOString(),
    age_hours: Math.max(0, Math.round(ageHours(s.publishedAt, at) * 100) / 100),
    views: s.stats.views ?? 0,
    engaged_views: s.stats.engagedViews ?? null,
    likes: s.stats.likes,
    comments: s.stats.comments,
    shares: s.stats.shares,
    saves: s.stats.saves,
  }));
  for (const part of chunk(rows, 200)) {
    const { error } = await admin.from("video_snapshots").insert(part);
    if (error) throw new Error(`Enregistrement des captures : ${error.message}`);
  }
  // Group updates by next date to limit round trips.
  const byNext = new Map<string, string[]>();
  for (const s of inputs) {
    const next = nextSnapshotAt(s.publishedAt, at, s.isOwn);
    const key = next ? next.toISOString() : "null";
    byNext.set(key, [...(byNext.get(key) ?? []), s.videoId]);
  }
  for (const [key, ids] of byNext) {
    for (const part of chunk(ids, 200)) {
      await admin
        .from("videos")
        .update({ last_snapshot_at: at.toISOString(), next_snapshot_at: key === "null" ? null : key })
        .in("id", part);
    }
  }
}

/** Videos whose snapshot is due, grouped for the platform snapshot jobs. */
export async function dueVideos(limit = 2000) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("videos")
    .select("id, platform, external_id, channel_id, platform_account_id, source_type, published_at")
    .lte("next_snapshot_at", new Date().toISOString())
    .order("next_snapshot_at")
    .limit(limit);
  return data ?? [];
}

/** Channels to collect: tracked by at least one brand (active), deduplicated. */
export async function activeTrackedChannels(platform?: Platform) {
  const admin = createAdminClient();
  let q = admin.from("tracked_sources").select("channel_id, platform").eq("active", true);
  if (platform) q = q.eq("platform", platform);
  const { data } = await q;
  const unique = new Map<string, Platform>();
  for (const r of data ?? []) unique.set(r.channel_id, r.platform as Platform);
  return [...unique].map(([channelId, p]) => ({ channelId, platform: p }));
}
