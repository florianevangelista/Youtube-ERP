import "server-only";
import type { JobHandler } from "@/core/jobs/types";
import { PermanentJobError } from "@/core/jobs/types";
import { asJson } from "@/core/db/helpers";
import { getAccountRef, upsertSourceChannel, withAccount } from "@/core/platforms/accounts";
import { ingestVideos, recordSnapshots } from "@/core/videos/ingest";
import { saveDailyAccountMetrics, saveOwnMetrics } from "@/core/videos/own-metrics";
import { getAdapterByAuthMethod } from "@/platforms/registry";
import type { PlatformAdapter } from "@/core/platforms/types";
import { queryVideos, userInfo } from "./adapter";

const syncAccount: JobHandler = async (payload, { admin }) => {
  const platformAccountId = String(payload.platformAccountId ?? "");
  const { data: account } = await admin.from("platform_accounts").select("auth_method").eq("id", platformAccountId).maybeSingle();
  if (!account) throw new PermanentJobError("Compte introuvable");
  const adapter = getAdapterByAuthMethod(account.auth_method as PlatformAdapter["authMethod"]);
  return withAccount(platformAccountId, async (ref) => {
    if (!ref.channelId) throw new PermanentJobError("Compte sans profil associé");
    if (account.auth_method === "tiktok_login_kit") {
      const user = await userInfo(ref.accessToken);
      if (user) {
        await upsertSourceChannel("tiktok", {
          externalId: ref.externalId,
          handle: user.username ?? null,
          displayName: user.display_name ?? null,
          avatarUrl: user.avatar_url ?? null,
          followerCount: user.follower_count ?? null,
          mediaCount: user.video_count ?? null,
        });
        await saveDailyAccountMetrics(ref.brandId, platformAccountId, [
          { day: new Date().toISOString().slice(0, 10), followers: user.follower_count ?? null },
        ]);
      }
    }
    const items = await adapter.listOwnContent(ref, { max: 100 });
    const map = await ingestVideos(ref.channelId, "tiktok", items, { sourceType: "own", platformAccountId });
    const videos = items
      .filter((i) => map.has(i.externalId))
      .map((i) => ({ id: map.get(i.externalId)!, externalId: i.externalId, publishedAt: i.publishedAt }));
    const metrics = await adapter.getOwnMetrics(ref, videos.map((v) => v.externalId));
    await saveOwnMetrics(ref.brandId, videos, metrics);
    await admin.from("platform_accounts").update({ last_synced_at: new Date().toISOString() }).eq("id", platformAccountId);
    const { enqueueJob } = await import("@/core/jobs/queue");
    await enqueueJob("videos.enrich", {}, { dedupeKey: "videos.enrich" });
    await enqueueJob("scores.compute", { channelId: ref.channelId }, { dedupeKey: `scores.compute:${ref.channelId}` });
    return { result: asJson({ videos: items.length }) };
  });
};

/** Snapshots of own TikTok videos (video/query, 20 IDs per call). */
const snapshots: JobHandler = async (payload, { admin }) => {
  const videoIds = (payload.videoIds as string[] | undefined) ?? [];
  const { data: videos } = await admin
    .from("videos")
    .select("id, external_id, published_at, platform_account_id, source_type")
    .in("id", videoIds);
  const byAccount = new Map<string, NonNullable<typeof videos>>();
  for (const v of videos ?? []) {
    if (!v.platform_account_id) continue;
    byAccount.set(v.platform_account_id, [...(byAccount.get(v.platform_account_id) ?? []), v]);
  }
  let captured = 0;
  for (const [accountId, list] of byAccount) {
    const ref = await getAccountRef(accountId);
    const stats = await queryVideos(ref.accessToken, list.map((v) => v.external_id));
    const inputs = list
      .filter((v) => stats.has(v.external_id))
      .map((v) => ({ videoId: v.id, publishedAt: new Date(v.published_at), isOwn: true, stats: stats.get(v.external_id)! }));
    await recordSnapshots(inputs);
    captured += inputs.length;
  }
  // Videos without an account (should not happen): stop scheduling them.
  const orphan = (videos ?? []).filter((v) => !v.platform_account_id).map((v) => v.id);
  if (orphan.length) await admin.from("videos").update({ next_snapshot_at: null }).in("id", orphan);
  return { result: asJson({ captured }) };
};

const handlers: Record<string, JobHandler> = {
  "tiktok.sync_account": syncAccount,
  "tiktok.snapshots": snapshots,
};

export default handlers;
