import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { asJson } from "@/core/db/helpers";
import { decryptSecret, encryptSecret } from "@/core/crypto/tokens";
import { PermanentJobError } from "@/core/jobs/types";
import { sizeClass } from "@/core/analytics/outlier";
import { chooseAccount } from "./connection";
import { TokenInvalidError } from "./http";
import { getAdapterByAuthMethod } from "@/platforms/registry";
import type { AccountRef, ChannelInfo, ConnectResult, Platform, PlatformAdapter, TokenSet } from "./types";

/**
 * Shared channel catalog: one row per (platform, external_id), whatever the
 * number of brands that track or own it. Collection is done once per channel.
 */
export async function upsertSourceChannel(platform: Platform, info: ChannelInfo): Promise<string> {
  const admin = createAdminClient();
  const row: Record<string, unknown> = {
    platform,
    external_id: info.externalId,
    handle: info.handle,
    display_name: info.displayName,
    avatar_url: info.avatarUrl,
    follower_count: info.followerCount,
    media_count: info.mediaCount,
    size_class: sizeClass(info.followerCount),
    metadata: asJson(info.metadata ?? {}),
  };
  if (info.uploadsPlaylistId) row.uploads_playlist_id = info.uploadsPlaylistId;
  // Do not erase known values with nulls.
  for (const k of Object.keys(row)) if (row[k] === null || row[k] === undefined) delete row[k];
  const { data, error } = await admin
    .from("source_channels")
    .upsert(row as never, { onConflict: "platform,external_id" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Enregistrement de la chaîne : ${error?.message}`);
  return data.id;
}

async function storeTokens(platformAccountId: string, tokens: TokenSet) {
  const admin = createAdminClient();
  const { error } = await admin.from("oauth_tokens").upsert(
    {
      platform_account_id: platformAccountId,
      access_token_enc: encryptSecret(tokens.accessToken),
      refresh_token_enc: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
      expires_at: tokens.expiresAt?.toISOString() ?? null,
      refresh_expires_at: tokens.refreshExpiresAt?.toISOString() ?? null,
      scopes: tokens.scopes,
    },
    { onConflict: "platform_account_id" },
  );
  if (error) throw new Error(`Enregistrement du jeton : ${error.message}`);
}

/**
 * Saves the account returned by an OAuth connection for a brand: one live
 * account per brand and platform, never shared between two brands.
 */
export async function saveConnection(brandId: string, adapter: PlatformAdapter, result: ConnectResult): Promise<{ id: string; handle: string | null }> {
  const admin = createAdminClient();
  const columns = "id, brand_id, external_id, auth_method, status, handle, display_name";
  const [ofBrand, ofCandidates] = await Promise.all([
    admin.from("platform_accounts").select(columns).eq("platform", adapter.platform).eq("brand_id", brandId),
    admin.from("platform_accounts").select(columns).eq("platform", adapter.platform).in("external_id", result.accounts.map((a) => a.externalId)),
  ]);
  const readError = ofBrand.error ?? ofCandidates.error;
  if (readError) throw new Error(`Lecture des comptes : ${readError.message}`);
  const rows = new Map([...(ofBrand.data ?? []), ...(ofCandidates.data ?? [])].map((r) => [r.id, r]));
  const choice = chooseAccount({
    brandId,
    authMethod: adapter.authMethod,
    candidates: result.accounts.map((a) => ({ externalId: a.externalId, handle: a.handle, name: a.displayName ?? a.handle ?? a.externalId })),
    linked: [...rows.values()].map((r) => ({
      id: r.id,
      brandId: r.brand_id,
      externalId: r.external_id,
      authMethod: r.auth_method,
      status: r.status,
      handle: r.handle,
      name: r.display_name ?? r.handle ?? r.external_id,
    })),
  });
  if (!choice.ok) throw new Error(choice.error);
  const acc = result.accounts.find((a) => a.externalId === choice.externalId)!;

  if (choice.moveAccountId) {
    const { data: moved, error } = await admin.rpc("move_disconnected_account", { p_account_id: choice.moveAccountId, p_brand_id: brandId });
    if (error || !moved) throw new Error(`Transfert du compte : ${error?.message ?? "il est encore connecté à une autre marque."}`);
  }
  const channelId = await upsertSourceChannel(adapter.platform, acc.channel);
  const { data, error } = await admin
    .from("platform_accounts")
    .upsert(
      {
        brand_id: brandId,
        platform: adapter.platform,
        external_id: acc.externalId,
        channel_id: channelId,
        handle: acc.handle,
        display_name: acc.displayName,
        account_type: acc.accountType,
        auth_method: adapter.authMethod,
        status: "active",
        status_detail: null,
        metadata: asJson(acc.metadata),
      },
      { onConflict: "platform,external_id,auth_method" },
    )
    .select("id")
    .single();
  if (error || !data) throw new Error(`Enregistrement du compte : ${error?.message}`);
  await storeTokens(data.id, acc.tokenOverride ?? result.tokens);
  // A brand's own channel is not a "tracked" competitor: drop such links.
  await admin.from("tracked_sources").delete().eq("brand_id", brandId).eq("channel_id", channelId);
  await admin.from("alerts").update({ resolved_at: new Date().toISOString() }).eq("dedupe_key", `token_expired:${data.id}`);
  return { id: data.id, handle: acc.handle };
}

async function markAccount(platformAccountId: string, status: "expired" | "error" | "active", detail: string | null) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_accounts")
    .update({ status, status_detail: detail })
    .eq("id", platformAccountId)
    .neq("status", "disconnected") // disconnected while a job was running
    .select("brand_id, handle, platform")
    .maybeSingle();
  if (status === "expired" && data) {
    await admin.from("alerts").upsert(
      {
        brand_id: data.brand_id,
        kind: "token_expired",
        title: `Reconnexion nécessaire : ${data.platform} ${data.handle ?? ""}`.trim(),
        body: detail ?? "Le jeton d'accès a expiré ou a été révoqué.",
        payload: asJson({ platformAccountId }),
        dedupe_key: `token_expired:${platformAccountId}`,
        resolved_at: null,
      },
      { onConflict: "dedupe_key" },
    );
  }
}

/**
 * Returns a usable access token for an account, refreshing it when it expires
 * within 5 minutes. Tokens are decrypted server-side only.
 */
export async function getAccountRef(platformAccountId: string): Promise<AccountRef & { platform: Platform; brandId: string; channelId: string | null }> {
  const admin = createAdminClient();
  const { data: account } = await admin.from("platform_accounts").select("*").eq("id", platformAccountId).maybeSingle();
  if (!account) throw new PermanentJobError("Compte de plateforme introuvable");
  if (account.status === "disconnected") throw new PermanentJobError("Compte déconnecté");
  const { data: tok } = await admin.from("oauth_tokens").select("*").eq("platform_account_id", platformAccountId).maybeSingle();
  if (!tok) {
    await markAccount(platformAccountId, "expired", "Aucun jeton enregistré");
    throw new PermanentJobError("Aucun jeton pour ce compte : reconnectez-le.");
  }
  let accessToken = decryptSecret(tok.access_token_enc);
  const expiresAt = tok.expires_at ? new Date(tok.expires_at) : null;
  if (expiresAt && expiresAt.getTime() < Date.now() + 5 * 60_000) {
    const adapter = getAdapterByAuthMethod(account.auth_method as PlatformAdapter["authMethod"]);
    const refresh = tok.refresh_token_enc ? decryptSecret(tok.refresh_token_enc) : null;
    if (!refresh) {
      await markAccount(platformAccountId, "expired", "Jeton expiré sans jeton de rafraîchissement");
      throw new PermanentJobError("Jeton expiré : reconnectez le compte.");
    }
    try {
      const fresh = await adapter.refreshToken(refresh);
      await storeTokens(platformAccountId, { ...fresh, refreshToken: fresh.refreshToken ?? refresh });
      accessToken = fresh.accessToken;
      if (account.status !== "active") await markAccount(platformAccountId, "active", null);
    } catch (error) {
      if (error instanceof TokenInvalidError || (error instanceof Error && /invalid_grant|40[03]/.test(error.message))) {
        await markAccount(platformAccountId, "expired", error.message);
        throw new PermanentJobError(`Jeton révoqué : ${error.message}`);
      }
      throw error;
    }
  }
  return {
    platformAccountId,
    externalId: account.external_id,
    metadata: (account.metadata ?? {}) as Record<string, unknown>,
    accessToken,
    platform: account.platform as Platform,
    brandId: account.brand_id,
    channelId: account.channel_id,
  };
}

/** Wraps a call made with an account token: 401 marks the account as expired. */
export async function withAccount<T>(platformAccountId: string, fn: (ref: Awaited<ReturnType<typeof getAccountRef>>) => Promise<T>): Promise<T> {
  const ref = await getAccountRef(platformAccountId);
  try {
    return await fn(ref);
  } catch (error) {
    if (error instanceof TokenInvalidError) {
      await markAccount(platformAccountId, "expired", error.message);
      throw new PermanentJobError(error.message);
    }
    throw error;
  }
}

/** Accounts whose token expires within `hours` (for tokens.refresh). */
export async function accountsExpiringWithin(hours: number): Promise<string[]> {
  const admin = createAdminClient();
  const limit = new Date(Date.now() + hours * 3_600_000).toISOString();
  const { data } = await admin.from("oauth_tokens").select("platform_account_id").lt("expires_at", limit);
  return (data ?? []).map((r) => r.platform_account_id);
}
