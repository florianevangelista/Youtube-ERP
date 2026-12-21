import "server-only";
import type { JobHandler } from "./types";
import { asJson } from "@/core/db/helpers";
import { activeTrackedChannels, dueVideos } from "@/core/videos/ingest";
import { accountsExpiringWithin, getAccountRef } from "@/core/platforms/accounts";
import { chunk } from "@/core/platforms/http";
import { getQuotaUsageToday } from "@/core/quota";
import { QUOTA_LABELS } from "@/core/quota/time";
import { scheduledJobTypes } from "@/core/modules/registry";

const SYNC_JOB: Record<string, string> = {
  youtube: "youtube.sync_account",
  instagram: "instagram.sync_account",
  tiktok: "tiktok.sync_account",
};

const COLLECT_JOB: Record<string, string> = {
  youtube: "youtube.collect_channel",
  instagram: "instagram.collect_channel",
};

async function brandIds(admin: Parameters<JobHandler>[1]["admin"]): Promise<string[]> {
  const { data } = await admin.from("brands").select("id");
  return (data ?? []).map((b) => b.id);
}

/**
 * Daily fan-out. Collection is queued per channel (not per brand) with a
 * dedupe key: a channel tracked by 3 brands is collected once.
 */
const daily: JobHandler = async (_payload, { admin, enqueue }) => {
  const day = new Date().toISOString().slice(0, 10);
  let queued = 0;
  for (const { channelId, platform } of await activeTrackedChannels()) {
    const type = COLLECT_JOB[platform];
    if (!type) continue;
    await enqueue(type, { channelId }, { brandId: null, dedupeKey: `${type}:${channelId}` });
    queued++;
  }
  const { data: accounts } = await admin.from("platform_accounts").select("id, platform, brand_id").eq("status", "active");
  for (const a of accounts ?? []) {
    const type = SYNC_JOB[a.platform];
    if (!type) continue;
    await enqueue(type, { platformAccountId: a.id }, { brandId: a.brand_id, dedupeKey: `${type}:${a.id}` });
    queued++;
  }
  await enqueue("tokens.refresh", {}, { brandId: null, dedupeKey: `tokens.refresh:${day}` });
  await enqueue("quota.check", {}, { brandId: null, dedupeKey: `quota.check:${day}`, runAfter: new Date(Date.now() + 6 * 3_600_000) });
  for (const brandId of await brandIds(admin)) {
    for (const type of ["alerts.check", ...scheduledJobTypes("daily")]) {
      await enqueue(type, { brandId }, { brandId, dedupeKey: `${type}:${brandId}:${day}`, runAfter: new Date(Date.now() + 2 * 3_600_000) });
    }
  }
  return { result: asJson({ queued }) };
};

const weekly: JobHandler = async (_payload, { admin, enqueue }) => {
  const day = new Date().toISOString().slice(0, 10);
  for (const brandId of await brandIds(admin)) {
    const types = ["niche.lift", "topics.refresh", "own.lift", "report.weekly", ...scheduledJobTypes("weekly")];
    let delay = 0;
    for (const type of types) {
      // Spread: lift before topics before the report.
      await enqueue(type, { brandId }, { brandId, dedupeKey: `${type}:${brandId}:${day}`, runAfter: new Date(Date.now() + delay * 60_000) });
      delay += 20;
    }
  }
};

const monthly: JobHandler = async (_payload, { admin, enqueue }) => {
  const day = new Date().toISOString().slice(0, 10);
  for (const brandId of await brandIds(admin)) {
    for (const type of ["report.monthly", "rules.review", ...scheduledJobTypes("monthly")]) {
      await enqueue(type, { brandId }, { brandId, dedupeKey: `${type}:${brandId}:${day}` });
    }
  }
};

/** Every 15 min: splits due snapshots into platform jobs (50 videos each). */
const snapshotsDue: JobHandler = async (_payload, { enqueue }) => {
  const videos = await dueVideos(3000);
  const byPlatform = new Map<string, string[]>();
  for (const v of videos) byPlatform.set(v.platform, [...(byPlatform.get(v.platform) ?? []), v.id]);
  let jobs = 0;
  for (const [platform, ids] of byPlatform) {
    for (const part of chunk(ids, 50)) {
      await enqueue(`${platform}.snapshots`, { videoIds: part }, { brandId: null, dedupeKey: `${platform}.snapshots:${part[0]}` });
      jobs++;
    }
  }
  return { result: asJson({ due: videos.length, jobs }) };
};

const tokensRefresh: JobHandler = async () => {
  const ids = await accountsExpiringWithin(24);
  let refreshed = 0;
  const errors: string[] = [];
  for (const id of ids) {
    try {
      await getAccountRef(id); // refreshes when close to expiry
      refreshed++;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  return { result: asJson({ refreshed, errors }) };
};

/** Alert when a quota passes 80 % of its daily limit. */
const quotaCheck: JobHandler = async (_payload, { admin }) => {
  for (const q of await getQuotaUsageToday()) {
    if (q.ratio < 0.8) continue;
    await admin.from("alerts").upsert(
      {
        brand_id: null,
        kind: "quota_near_limit",
        title: `Quota ${QUOTA_LABELS[q.key]} à ${Math.round(q.ratio * 100)} %`,
        body: `${q.units} unités utilisées sur ${q.limit} aujourd'hui. Les tâches s'arrêtent avant la limite et reprennent après la remise à zéro.`,
        payload: asJson(q),
        dedupe_key: `quota_near_limit:${q.key}:${q.day}`,
        resolved_at: null,
      },
      { onConflict: "dedupe_key" },
    );
  }
};

const handlers: Record<string, JobHandler> = {
  "scheduler.daily": daily,
  "scheduler.weekly": weekly,
  "scheduler.monthly": monthly,
  "snapshots.due": snapshotsDue,
  "tokens.refresh": tokensRefresh,
  "quota.check": quotaCheck,
};

export default handlers;
