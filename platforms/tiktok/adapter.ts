import "server-only";
import { hasEnv, requireEnv } from "@/core/config/env";
import { consumeQuota } from "@/core/quota";
import { chunk, fetchJson, PlatformApiError } from "@/core/platforms/http";
import type {
  AccountRef,
  ConnectResult,
  OwnContentItem,
  OwnMetrics,
  PlatformAdapter,
  PublicStats,
  TokenSet,
} from "@/core/platforms/types";

/**
 * TikTok: Login Kit + Display API for the brand's own account (public
 * counters), and the Business API for detailed metrics (watch time, full
 * watch rate). Business API field names are à confirmer.
 * No official API gives competitor videos: tracked content is unavailable.
 */
const API = "https://open.tiktokapis.com/v2";
const SCOPES = ["user.info.basic", "user.info.profile", "user.info.stats", "video.list"];
const VIDEO_FIELDS = "id,title,video_description,create_time,duration,cover_image_url,share_url,view_count,like_count,comment_count,share_count,width,height";

type TtToken = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  open_id?: string;
  scope?: string;
};

type TtVideo = {
  id: string;
  title?: string;
  video_description?: string;
  create_time?: number;
  duration?: number;
  cover_image_url?: string;
  share_url?: string;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
  share_count?: number;
  width?: number;
  height?: number;
};

function toTokens(t: TtToken): TokenSet {
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    expiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : null,
    refreshExpiresAt: t.refresh_expires_in ? new Date(Date.now() + t.refresh_expires_in * 1000) : null,
    scopes: (t.scope ?? SCOPES.join(",")).split(","),
  };
}

async function tokenRequest(body: Record<string, string>): Promise<TtToken> {
  const res = await fetchJson<TtToken & { error?: string; error_description?: string }>(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: requireEnv("TIKTOK_CLIENT_KEY"), client_secret: requireEnv("TIKTOK_CLIENT_SECRET"), ...body }),
    label: "TikTok OAuth",
  });
  if (res.error) throw new PlatformApiError(`TikTok OAuth : ${res.error} ${res.error_description ?? ""}`, 400, res);
  return res;
}

async function ttApi<T>(path: string, token: string, init: { method?: string; body?: unknown; query?: Record<string, string> } = {}): Promise<T> {
  await consumeQuota("tiktok", 1);
  const qs = init.query ? `?${new URLSearchParams(init.query)}` : "";
  const res = await fetchJson<{ data?: T; error?: { code?: string; message?: string } }>(`${API}/${path}${qs}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    label: `TikTok ${path}`,
  });
  if (res.error && res.error.code && res.error.code !== "ok") {
    throw new PlatformApiError(`TikTok ${path} : ${res.error.code} ${res.error.message ?? ""}`, 400, res);
  }
  return res.data as T;
}

function videoToItem(v: TtVideo): OwnContentItem {
  const text = v.title || v.video_description || "";
  return {
    externalId: v.id,
    title: text.split("\n")[0]!.slice(0, 200),
    description: v.video_description ?? "",
    publishedAt: v.create_time ? new Date(v.create_time * 1000).toISOString() : new Date().toISOString(),
    durationS: v.duration ?? null,
    format: "tiktok",
    thumbnailUrl: v.cover_image_url ?? null,
    permalink: v.share_url ?? null,
    width: v.width ?? null,
    height: v.height ?? null,
    raw: {},
    stats: {
      views: v.view_count ?? 0,
      likes: v.like_count ?? null,
      comments: v.comment_count ?? null,
      shares: v.share_count ?? null,
      saves: null,
    },
  };
}

export async function queryVideos(token: string, ids: string[]): Promise<Map<string, PublicStats>> {
  const out = new Map<string, PublicStats>();
  for (const part of chunk(ids, 20)) {
    const data = await ttApi<{ videos?: TtVideo[] }>("video/query/", token, {
      method: "POST",
      query: { fields: VIDEO_FIELDS },
      body: { filters: { video_ids: part } },
    });
    for (const v of data?.videos ?? []) out.set(v.id, videoToItem(v).stats);
  }
  return out;
}

export async function userInfo(token: string) {
  const data = await ttApi<{ user?: { open_id: string; display_name?: string; username?: string; avatar_url?: string; follower_count?: number; video_count?: number } }>(
    "user/info/",
    token,
    { query: { fields: "open_id,display_name,username,avatar_url,follower_count,video_count" } },
  );
  return data?.user;
}

export const tiktokAdapter: PlatformAdapter = {
  platform: "tiktok",
  authMethod: "tiktok_login_kit",
  capabilities: {
    ownContent: true,
    retentionCurve: false,
    impressions: false,
    trackedContent: false,
    discovery: false,
    metrics: ["vues", "likes", "commentaires", "partages"],
    limitations: [
      "Le Login Kit ne donne que les compteurs publics de vos vidéos.",
      "Pour la durée de visionnage et le taux de visionnage complet, connectez aussi un compte TikTok Business.",
      "Aucune API officielle ne donne les vidéos des concurrents : pas de veille TikTok automatique.",
    ],
  },
  isConfigured: () => hasEnv("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"),
  authorizationUrl(state, redirectUri) {
    const qs = new URLSearchParams({
      client_key: requireEnv("TIKTOK_CLIENT_KEY"),
      scope: SCOPES.join(","),
      response_type: "code",
      redirect_uri: redirectUri,
      state,
    });
    return `https://www.tiktok.com/v2/auth/authorize/?${qs}`;
  },
  async connect(code, redirectUri): Promise<ConnectResult> {
    const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
    const tokens = toTokens(t);
    const user = await userInfo(tokens.accessToken);
    const externalId = user?.open_id ?? t.open_id ?? "";
    return {
      tokens,
      accounts: [
        {
          externalId,
          handle: user?.username ?? null,
          displayName: user?.display_name ?? null,
          accountType: "creator",
          channel: {
            externalId,
            handle: user?.username ?? null,
            displayName: user?.display_name ?? null,
            avatarUrl: user?.avatar_url ?? null,
            followerCount: user?.follower_count ?? null,
            mediaCount: user?.video_count ?? null,
          },
          metadata: {},
        },
      ],
    };
  },
  async refreshToken(refreshToken) {
    return toTokens(await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken }));
  },
  async listOwnContent(account: AccountRef, options = {}) {
    const max = options.max ?? 100;
    const out: OwnContentItem[] = [];
    let cursor: number | undefined;
    while (out.length < max) {
      const data = await ttApi<{ videos?: TtVideo[]; cursor?: number; has_more?: boolean }>("video/list/", account.accessToken, {
        method: "POST",
        query: { fields: VIDEO_FIELDS },
        body: { max_count: 20, ...(cursor ? { cursor } : {}) },
      });
      out.push(...(data?.videos ?? []).map(videoToItem));
      if (!data?.has_more || !data.cursor) break;
      cursor = data.cursor;
    }
    return options.since ? out.filter((i) => new Date(i.publishedAt) >= options.since!) : out;
  },
  async getOwnMetrics(account, externalIds) {
    const stats = await queryVideos(account.accessToken, externalIds);
    const out = new Map<string, OwnMetrics>();
    for (const [id, s] of stats) out.set(id, { views: s.views, likes: s.likes, comments: s.comments, shares: s.shares });
    return out;
  },
  async getPublicStats() {
    return new Map();
  },
  quotaCost: () => 1,
};

/* ------------------------------------------------------------------ */
/* TikTok Business API (à confirmer: endpoints and field names)        */
/* ------------------------------------------------------------------ */

const BUSINESS_API = "https://business-api.tiktok.com/open_api/v1.3";

async function businessApi<T>(path: string, token: string, query: Record<string, string>): Promise<T> {
  await consumeQuota("tiktok", 1);
  const res = await fetchJson<{ code?: number; message?: string; data?: T }>(`${BUSINESS_API}/${path}?${new URLSearchParams(query)}`, {
    headers: { "Access-Token": token },
    label: `TikTok Business ${path}`,
  });
  if (res.code && res.code !== 0) throw new PlatformApiError(`TikTok Business ${path} : ${res.code} ${res.message ?? ""}`, 400, res);
  return res.data as T;
}

type BizVideo = {
  item_id: string;
  create_time?: number;
  caption?: string;
  thumbnail_url?: string;
  share_url?: string;
  video_duration?: number;
  video_views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  reach?: number;
  average_time_watched?: number;
  total_time_watched?: number;
  full_video_watched_rate?: number;
};

const BIZ_FIELDS = [
  "item_id", "create_time", "caption", "thumbnail_url", "share_url", "video_duration", "video_views",
  "likes", "comments", "shares", "reach", "average_time_watched", "total_time_watched", "full_video_watched_rate",
];

async function listBusinessVideos(account: AccountRef, max = 100): Promise<BizVideo[]> {
  const out: BizVideo[] = [];
  let cursor: number | undefined;
  while (out.length < max) {
    const data = await businessApi<{ videos?: BizVideo[]; cursor?: number; has_more?: boolean }>("business/video/list/", account.accessToken, {
      business_id: account.externalId,
      fields: JSON.stringify(BIZ_FIELDS),
      max_count: "20",
      ...(cursor ? { cursor: String(cursor) } : {}),
    });
    out.push(...(data?.videos ?? []));
    if (!data?.has_more || !data.cursor) break;
    cursor = data.cursor;
  }
  return out;
}

function bizToItem(v: BizVideo): OwnContentItem {
  const caption = v.caption ?? "";
  return {
    externalId: v.item_id,
    title: caption.split("\n")[0]!.slice(0, 200),
    description: caption,
    publishedAt: v.create_time ? new Date(v.create_time * 1000).toISOString() : new Date().toISOString(),
    durationS: v.video_duration ?? null,
    format: "tiktok",
    thumbnailUrl: v.thumbnail_url ?? null,
    permalink: v.share_url ?? null,
    width: null,
    height: null,
    raw: {},
    stats: { views: v.video_views ?? 0, likes: v.likes ?? null, comments: v.comments ?? null, shares: v.shares ?? null, saves: null },
  };
}

export const tiktokBusinessAdapter: PlatformAdapter = {
  ...tiktokAdapter,
  authMethod: "tiktok_business",
  capabilities: {
    ...tiktokAdapter.capabilities,
    metrics: ["vues", "portée", "durée moyenne", "taux de visionnage complet", "likes", "commentaires", "partages"],
    limitations: ["Noms des champs de l'API Business à confirmer dans la documentation TikTok au moment de la configuration."],
  },
  isConfigured: () => hasEnv("TIKTOK_BUSINESS_APP_ID", "TIKTOK_BUSINESS_SECRET"),
  authorizationUrl(state, redirectUri) {
    const qs = new URLSearchParams({ client_key: requireEnv("TIKTOK_BUSINESS_APP_ID"), redirect_uri: redirectUri, state, scope: "user.info.basic,video.insights" });
    return `https://www.tiktok.com/v2/auth/authorize/?${qs}`;
  },
  async connect(code, redirectUri) {
    const res = await fetchJson<{ data?: { access_token: string; refresh_token?: string; expires_in?: number; refresh_token_expires_in?: number; open_id?: string; scope?: string } }>(
      `${BUSINESS_API}/tt_user/oauth2/token/`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: requireEnv("TIKTOK_BUSINESS_APP_ID"),
          client_secret: requireEnv("TIKTOK_BUSINESS_SECRET"),
          grant_type: "authorization_code",
          auth_code: code,
          redirect_uri: redirectUri,
        }),
        label: "TikTok Business OAuth",
      },
    );
    const d = res.data;
    if (!d?.access_token) throw new PlatformApiError("TikTok Business : jeton absent de la réponse", 400, res);
    const tokens: TokenSet = {
      accessToken: d.access_token,
      refreshToken: d.refresh_token ?? null,
      expiresAt: d.expires_in ? new Date(Date.now() + d.expires_in * 1000) : null,
      refreshExpiresAt: d.refresh_token_expires_in ? new Date(Date.now() + d.refresh_token_expires_in * 1000) : null,
      scopes: (d.scope ?? "").split(","),
    };
    const info = await businessApi<{ username?: string; display_name?: string; profile_image?: string; followers_count?: number; videos_count?: number }>(
      "business/get/",
      tokens.accessToken,
      { business_id: d.open_id ?? "", fields: JSON.stringify(["username", "display_name", "profile_image", "followers_count", "videos_count"]) },
    );
    const externalId = d.open_id ?? "";
    return {
      tokens,
      accounts: [
        {
          externalId,
          handle: info?.username ?? null,
          displayName: info?.display_name ?? null,
          accountType: "business",
          channel: {
            externalId,
            handle: info?.username ?? null,
            displayName: info?.display_name ?? null,
            avatarUrl: info?.profile_image ?? null,
            followerCount: info?.followers_count ?? null,
            mediaCount: info?.videos_count ?? null,
          },
          metadata: {},
        },
      ],
    };
  },
  async refreshToken(refreshToken) {
    const res = await fetchJson<{ data?: { access_token: string; refresh_token?: string; expires_in?: number } }>(`${BUSINESS_API}/tt_user/oauth2/refresh_token/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: requireEnv("TIKTOK_BUSINESS_APP_ID"),
        client_secret: requireEnv("TIKTOK_BUSINESS_SECRET"),
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      label: "TikTok Business OAuth (rafraîchissement)",
    });
    if (!res.data?.access_token) throw new PlatformApiError("TikTok Business : rafraîchissement refusé", 400, res);
    return {
      accessToken: res.data.access_token,
      refreshToken: res.data.refresh_token ?? refreshToken,
      expiresAt: res.data.expires_in ? new Date(Date.now() + res.data.expires_in * 1000) : null,
      refreshExpiresAt: null,
      scopes: [],
    };
  },
  async listOwnContent(account, options = {}) {
    const items = (await listBusinessVideos(account, options.max ?? 100)).map(bizToItem);
    return options.since ? items.filter((i) => new Date(i.publishedAt) >= options.since!) : items;
  },
  async getOwnMetrics(account, externalIds) {
    const wanted = new Set(externalIds);
    const out = new Map<string, OwnMetrics>();
    for (const v of await listBusinessVideos(account, 200)) {
      if (!wanted.has(v.item_id)) continue;
      out.set(v.item_id, {
        views: v.video_views ?? null,
        reach: v.reach ?? null,
        avgWatchTimeS: v.average_time_watched ?? null,
        totalWatchTimeS: v.total_time_watched ?? null,
        fullWatchRate: v.full_video_watched_rate != null ? (v.full_video_watched_rate > 1 ? v.full_video_watched_rate / 100 : v.full_video_watched_rate) : null,
        likes: v.likes ?? null,
        comments: v.comments ?? null,
        shares: v.shares ?? null,
      });
    }
    return out;
  },
};
