import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { enqueueJob } from "@/core/jobs/queue";
import { getAccountRef, upsertSourceChannel } from "@/core/platforms/accounts";
import { getPlatformAdapter } from "@/platforms/registry";
import { parseChannelInput } from "@/platforms/youtube/adapter";
import type { ChannelInfo, Platform } from "@/core/platforms/types";

const COLLECT: Partial<Record<Platform, string>> = {
  youtube: "youtube.collect_channel",
  instagram: "instagram.collect_channel",
};

/**
 * Looks the channel up in the shared catalog first: a channel already known
 * (tracked by another brand) costs no API call.
 */
async function findInCatalog(platform: Platform, input: string): Promise<string | null> {
  const admin = createAdminClient();
  if (platform === "youtube") {
    const parsed = parseChannelInput(input);
    if (parsed?.id) {
      const { data } = await admin.from("source_channels").select("id").eq("platform", platform).eq("external_id", parsed.id).maybeSingle();
      return data?.id ?? null;
    }
    if (parsed?.handle) {
      const { data } = await admin.from("source_channels").select("id").eq("platform", platform).ilike("handle", parsed.handle).maybeSingle();
      return data?.id ?? null;
    }
    return null;
  }
  const handle = input.trim().replace(/^.*\.com\//, "").replace(/^@/, "").replace(/\/.*$/, "");
  const { data } = await admin.from("source_channels").select("id").eq("platform", platform).ilike("handle", handle).maybeSingle();
  return data?.id ?? null;
}

export async function addTrackedSource(brandId: string, platform: Platform, input: string, origin: "manual" | "discovered" = "manual") {
  const admin = createAdminClient();
  const adapter = getPlatformAdapter(platform);
  if (!adapter.capabilities.trackedContent || !adapter.resolveTrackedChannel) {
    throw new Error(`Le suivi de comptes ${platform} n'est pas possible via une API officielle.`);
  }
  let channelId = await findInCatalog(platform, input);
  if (!channelId) {
    let info: ChannelInfo | null;
    if (platform === "instagram") {
      const { data: acc } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).eq("platform", "instagram").eq("status", "active").limit(1);
      if (!acc?.[0]) throw new Error("Connectez d'abord un compte Instagram professionnel de la marque (nécessaire pour Business Discovery).");
      info = await adapter.resolveTrackedChannel(input, await getAccountRef(acc[0].id));
    } else {
      info = await adapter.resolveTrackedChannel(input);
    }
    if (!info) throw new Error("Compte introuvable. Vérifiez l'URL ou le @nom (Instagram : compte professionnel uniquement).");
    channelId = await upsertSourceChannel(platform, info);
  }
  const { data: own } = await admin.from("platform_accounts").select("id").eq("brand_id", brandId).eq("channel_id", channelId).maybeSingle();
  if (own) throw new Error("C'est un compte de la marque : il est déjà analysé comme compte propre.");
  const { error } = await admin
    .from("tracked_sources")
    .upsert({ brand_id: brandId, channel_id: channelId, platform, origin, active: true }, { onConflict: "brand_id,channel_id" });
  if (error) throw new Error(error.message);
  const type = COLLECT[platform];
  // Dedupe key per channel + "collected recently" check in the job: no double quota.
  if (type) await enqueueJob(type, { channelId }, { brandId: null, dedupeKey: `${type}:${channelId}` });
  return channelId;
}

export async function setTrackedActive(brandId: string, trackedId: string, active: boolean) {
  const admin = createAdminClient();
  await admin.from("tracked_sources").update({ active }).eq("id", trackedId).eq("brand_id", brandId);
}

export async function removeTrackedSource(brandId: string, trackedId: string) {
  const admin = createAdminClient();
  // Catalog rows stay: other brands may track the same channel.
  await admin.from("tracked_sources").delete().eq("id", trackedId).eq("brand_id", brandId);
}

export async function listTrackedSources(brandId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("tracked_sources")
    .select("id, platform, origin, active, added_at, source_channels(id, handle, display_name, avatar_url, follower_count, size_class, last_collected_at, collect_error)")
    .eq("brand_id", brandId)
    .order("added_at", { ascending: false });
  return data ?? [];
}
