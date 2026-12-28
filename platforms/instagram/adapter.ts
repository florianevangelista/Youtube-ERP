import "server-only";
import { hasEnv, requireEnv, serverEnv } from "@/core/config/env";
import { consumeQuota } from "@/core/quota";
import { instagramFormat } from "@/core/analytics/format";
import { fetchJson, PlatformApiError } from "@/core/platforms/http";
import type {
  AccountRef,
  ConnectResult,
  OwnContentItem,
  OwnMetrics,
  PlatformAdapter,
} from "@/core/platforms/types";

/**
 * Instagram API with Unified Login (professional accounts only). It is built
 * on Facebook Login for Business: the permissions are not listed in the URL,
 * they live in the configuration created in the Meta dashboard.
 */
const REQUIRED_SCOPES = ["instagram_basic", "instagram_manage_insights"];

function version(): string {
  return serverEnv().META_GRAPH_VERSION ?? "v27.0";
}

function graph(path: string): string {
  return `https://graph.facebook.com/${version()}/${path.replace(/^\//, "")}`;
}

export async function graphGet<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  await consumeQuota("instagram", 1);
  const qs = new URLSearchParams({ ...params, access_token: token });
  return fetchJson<T>(`${graph(path)}?${qs}`, { label: `Instagram ${path.split("?")[0]}` });
}

type IgAccount = { id: string; username?: string; name?: string; profile_picture_url?: string; followers_count?: number; media_count?: number };

type FbToken = { access_token: string; expires_in?: number };

type IgMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  timestamp?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  like_count?: number;
  comments_count?: number;
  view_count?: number;
};

const MEDIA_FIELDS = "id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count";

export function mediaToItem(m: IgMedia): OwnContentItem {
  const caption = m.caption ?? "";
  return {
    externalId: m.id,
    title: caption.split("\n")[0]!.slice(0, 200),
    description: caption,
    publishedAt: m.timestamp ?? new Date().toISOString(),
    durationS: null,
    format: instagramFormat(m.media_type, m.media_product_type),
    thumbnailUrl: m.thumbnail_url ?? (m.media_type === "IMAGE" ? (m.media_url ?? null) : null),
    permalink: m.permalink ?? null,
    width: null,
    height: null,
    raw: { mediaType: m.media_type ?? null, productType: m.media_product_type ?? null },
    stats: {
      views: m.view_count ?? 0,
      likes: m.like_count ?? null,
      comments: m.comments_count ?? null,
      shares: null,
      saves: null,
    },
  };
}

/** Permissions really granted: a missing one would only show up later, as empty statistics. */
async function grantedScopes(token: string): Promise<string[]> {
  const { data } = await fetchJson<{ data?: { scopes?: string[] } }>(
    `${graph("debug_token")}?${new URLSearchParams({
      input_token: token,
      access_token: `${requireEnv("META_APP_ID")}|${requireEnv("META_APP_SECRET")}`,
    })}`,
    { label: "Meta (autorisations)" },
  );
  return data?.scopes ?? [];
}

/** Insight metrics per media kind (à confirmer: names evolve between versions). */
const REEL_METRICS = ["views", "reach", "likes", "comments", "shares", "saved", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time"];
const POST_METRICS = ["views", "reach", "likes", "comments", "shares", "saved"];

export const instagramAdapter: PlatformAdapter = {
  platform: "instagram",
  authMethod: "facebook_login",
  capabilities: {
    ownContent: true,
    retentionCurve: false,
    impressions: false,
    trackedContent: true,
    discovery: false,
    metrics: ["vues", "portée", "likes", "commentaires", "partages", "enregistrements", "durée moyenne de visionnage"],
    limitations: [
      "Comptes professionnels (Business ou Creator) uniquement, rattachés à un portefeuille business Meta.",
      "Pas de courbe de rétention par Reel.",
      "Comptes suivis via Business Discovery : likes et commentaires publics, vues non garanties (à confirmer).",
    ],
  },
  isConfigured: () => hasEnv("META_APP_ID", "META_APP_SECRET", "META_CONFIG_ID"),
  authorizationUrl(state, redirectUri) {
    const qs = new URLSearchParams({
      client_id: requireEnv("META_APP_ID"),
      config_id: requireEnv("META_CONFIG_ID"),
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      // Required for system user tokens; same parameters as the login URL Meta generates.
      override_default_response_type: "true",
      // Always lets the user pick the account instead of reusing the open Facebook session.
      prompt: "login",
    });
    return `https://www.facebook.com/${version()}/dialog/oauth?${qs}`;
  },
  async connect(code, redirectUri): Promise<ConnectResult> {
    const token = await fetchJson<FbToken>(
      `${graph("oauth/access_token")}?${new URLSearchParams({
        client_id: requireEnv("META_APP_ID"),
        client_secret: requireEnv("META_APP_SECRET"),
        redirect_uri: redirectUri,
        code,
      })}`,
      { label: "Connexion Meta" },
    );
    const scopes = await grantedScopes(token.access_token);
    const missing = REQUIRED_SCOPES.filter((s) => !scopes.includes(s));
    if (missing.length > 0) {
      throw new Error(`Autorisation manquante : ${missing.join(", ")}. Ajoutez-la à la configuration dans Meta for Developers, puis reconnectez le compte.`);
    }
    // One token covers every account shared by the business portfolio.
    const shared = await graphGet<{ data?: IgAccount[] }>(
      "me/assigned_instagram_accounts",
      { fields: "id,username,name,profile_picture_url,followers_count,media_count", limit: "100" },
      token.access_token,
    );
    return {
      tokens: {
        accessToken: token.access_token,
        refreshToken: null,
        // Absent when the configuration asks for a token that never expires.
        expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
        refreshExpiresAt: null,
        scopes,
      },
      accounts: (shared.data ?? []).map((ig) => ({
        externalId: ig.id,
        handle: ig.username ?? null,
        displayName: ig.name ?? null,
        accountType: "business",
        channel: {
          externalId: ig.id,
          handle: ig.username ?? null,
          displayName: ig.name ?? ig.username ?? null,
          avatarUrl: ig.profile_picture_url ?? null,
          followerCount: ig.followers_count ?? null,
          mediaCount: ig.media_count ?? null,
        },
        metadata: {},
      })),
    };
  },
  async refreshToken() {
    throw new PlatformApiError("Les jetons Instagram se renouvellent en reconnectant le compte.", 400, null);
  },
  async listOwnContent(account: AccountRef, options = {}) {
    const max = options.max ?? 100;
    const out: OwnContentItem[] = [];
    let after: string | undefined;
    while (out.length < max) {
      const res = await graphGet<{ data?: IgMedia[]; paging?: { cursors?: { after?: string }; next?: string } }>(
        `${account.externalId}/media`,
        { fields: MEDIA_FIELDS, limit: "50", ...(after ? { after } : {}) },
        account.accessToken,
      );
      const items = (res.data ?? []).map(mediaToItem);
      out.push(...items);
      if (options.since && items.some((i) => new Date(i.publishedAt) < options.since!)) break;
      if (!res.paging?.next) break;
      after = res.paging.cursors?.after;
    }
    return options.since ? out.filter((i) => new Date(i.publishedAt) >= options.since!) : out;
  },
  async getOwnMetrics(account, externalIds) {
    const out = new Map<string, OwnMetrics>();
    for (const id of externalIds) {
      let values: Record<string, number> = {};
      for (const metrics of [REEL_METRICS, POST_METRICS]) {
        try {
          const res = await graphGet<{ data?: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
            `${id}/insights`,
            { metric: metrics.join(",") },
            account.accessToken,
          );
          values = Object.fromEntries((res.data ?? []).map((d) => [d.name, d.total_value?.value ?? d.values?.[0]?.value ?? 0]));
          break;
        } catch (error) {
          // Reel-only metrics on a photo → retry with the post set.
          if (!(error instanceof PlatformApiError && error.status === 400)) throw error;
        }
      }
      out.set(id, {
        views: values.views ?? null,
        reach: values.reach ?? null,
        likes: values.likes ?? null,
        comments: values.comments ?? null,
        shares: values.shares ?? null,
        saves: values.saved ?? null,
        avgWatchTimeS: values.ig_reels_avg_watch_time != null ? values.ig_reels_avg_watch_time / 1000 : null,
        totalWatchTimeS: values.ig_reels_video_view_total_time != null ? values.ig_reels_video_view_total_time / 1000 : null,
      });
    }
    return out;
  },
  async resolveTrackedChannel(input, account) {
    if (!account) throw new Error("Connectez d'abord un compte Instagram professionnel de la marque (Business Discovery).");
    const username = input.trim().replace(/^.*instagram\.com\//, "").replace(/^@/, "").replace(/\/.*$/, "");
    if (!username) return null;
    try {
      const res = await graphGet<{ business_discovery?: { id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number; media_count?: number } }>(
        account.externalId,
        { fields: `business_discovery.username(${username}){id,username,name,profile_picture_url,followers_count,media_count}` },
        account.accessToken,
      );
      const b = res.business_discovery;
      if (!b) return null;
      return {
        externalId: b.id,
        handle: b.username,
        displayName: b.name ?? b.username,
        avatarUrl: b.profile_picture_url ?? null,
        followerCount: b.followers_count ?? null,
        mediaCount: b.media_count ?? null,
        metadata: {},
      };
    } catch (error) {
      if (error instanceof PlatformApiError && error.status === 400) return null; // not a professional account
      throw error;
    }
  },
  async listTrackedContent(channel, account) {
    if (!account) throw new Error("Aucun compte Instagram connecté pour Business Discovery.");
    const res = await graphGet<{ business_discovery?: { followers_count?: number; media?: { data?: IgMedia[] } } }>(
      account.externalId,
      {
        fields: `business_discovery.username(${channel.handle}){followers_count,media_count,media.limit(50){id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count,view_count}}`,
      },
      account.accessToken,
    );
    return (res.business_discovery?.media?.data ?? []).map(mediaToItem);
  },
  quotaCost: () => 1,
};
