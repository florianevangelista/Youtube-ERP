import "server-only";
import { hasEnv, requireEnv } from "@/core/config/env";
import { detectYouTubeFormat, parseIsoDuration } from "@/core/analytics/format";
import { chunk, fetchJson, PlatformApiError } from "@/core/platforms/http";
import type {
  AccountRef,
  ChannelInfo,
  ConnectResult,
  OwnContentItem,
  OwnMetrics,
  PlatformAdapter,
  PublicStats,
  RetentionData,
  TokenSet,
} from "@/core/platforms/types";
import { analyticsApi, dataApi, reportRows, YOUTUBE_COSTS, type YtChannel, type YtVideo } from "./api";

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

type GoogleToken = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };

function toTokenSet(t: GoogleToken): TokenSet {
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    expiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : null,
    refreshExpiresAt: null,
    scopes: (t.scope ?? SCOPES.join(" ")).split(" "),
  };
}

function num(v: string | number | undefined | null): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function channelInfo(c: YtChannel): ChannelInfo {
  const thumbs = c.snippet?.thumbnails ?? {};
  return {
    externalId: c.id,
    handle: c.snippet?.customUrl ?? null,
    displayName: c.snippet?.title ?? null,
    avatarUrl: thumbs.medium?.url ?? thumbs.default?.url ?? null,
    followerCount: c.statistics?.hiddenSubscriberCount ? null : num(c.statistics?.subscriberCount),
    mediaCount: num(c.statistics?.videoCount),
    uploadsPlaylistId: c.contentDetails?.relatedPlaylists?.uploads ?? `UU${c.id.slice(2)}`,
    metadata: {},
  };
}

export function videoToItem(v: YtVideo): OwnContentItem {
  const durationS = parseIsoDuration(v.contentDetails?.duration);
  const stream = v.fileDetails?.videoStreams?.[0];
  const width = stream?.widthPixels ?? null;
  const height = stream?.heightPixels ?? null;
  const isLive = Boolean(v.liveStreamingDetails) || (v.snippet?.liveBroadcastContent ?? "none") !== "none";
  const format = detectYouTubeFormat({ durationS, width, height, isLive });
  const thumbs = v.snippet?.thumbnails ?? {};
  return {
    externalId: v.id,
    title: v.snippet?.title ?? "",
    description: v.snippet?.description ?? "",
    publishedAt: v.snippet?.publishedAt ?? new Date().toISOString(),
    durationS,
    format,
    thumbnailUrl: thumbs.maxres?.url ?? thumbs.high?.url ?? thumbs.medium?.url ?? thumbs.default?.url ?? null,
    permalink: format === "short" ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
    width,
    height,
    raw: { durationIso: v.contentDetails?.duration ?? null, live: isLive, tags: v.snippet?.tags ?? [] },
    stats: {
      views: num(v.statistics?.viewCount) ?? 0,
      likes: num(v.statistics?.likeCount),
      comments: num(v.statistics?.commentCount),
      shares: null,
      saves: null,
    },
  };
}

/** Parses a channel URL, @handle or channel ID. */
export function parseChannelInput(input: string): { id?: string; handle?: string } | null {
  const s = input.trim();
  if (!s) return null;
  const idMatch = s.match(/(UC[\w-]{22})/);
  if (idMatch) return { id: idMatch[1] };
  const handleMatch = s.match(/@([\w.-]{3,30})/);
  if (handleMatch) return { handle: `@${handleMatch[1]}` };
  if (/^[\w.-]{3,30}$/.test(s)) return { handle: `@${s}` };
  return null;
}

/** Newest uploads of a playlist, stopping at already known IDs. */
export async function listUploads(
  playlistId: string,
  options: { maxPages: number; stopAt?: Set<string>; accessToken?: string | null },
): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < options.maxPages; page++) {
    let res: { items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string };
    try {
      res = await dataApi(
        "playlistItems",
        { part: "contentDetails", playlistId, maxResults: "50", ...(pageToken ? { pageToken } : {}) },
        { accessToken: options.accessToken },
      );
    } catch (error) {
      if (error instanceof PlatformApiError && error.status === 404) return ids; // empty channel
      throw error;
    }
    let reachedKnown = false;
    for (const it of res.items ?? []) {
      const id = it.contentDetails?.videoId;
      if (!id) continue;
      if (options.stopAt?.has(id)) {
        reachedKnown = true;
        break;
      }
      ids.push(id);
    }
    if (reachedKnown || !res.nextPageToken) break;
    pageToken = res.nextPageToken;
  }
  return ids;
}

export async function fetchVideos(ids: string[], options: { own?: boolean; accessToken?: string | null } = {}): Promise<YtVideo[]> {
  const out: YtVideo[] = [];
  for (const part of chunk(ids, 50)) {
    const base = "snippet,contentDetails,statistics,liveStreamingDetails";
    let res: { items?: YtVideo[] };
    try {
      res = await dataApi(
        "videos",
        { part: options.own ? `${base},fileDetails` : base, id: part.join(","), maxResults: "50" },
        { accessToken: options.accessToken },
      );
    } catch (error) {
      // fileDetails needs owner access (à confirmer): retry without it.
      if (options.own && error instanceof PlatformApiError && error.status === 403) {
        res = await dataApi("videos", { part: base, id: part.join(","), maxResults: "50" }, { accessToken: options.accessToken });
      } else throw error;
    }
    out.push(...(res.items ?? []));
  }
  return out;
}

async function tryAnalytics(params: Record<string, string>, token: string) {
  try {
    return reportRows(await analyticsApi(params, token));
  } catch (error) {
    // Metric not available for this channel / API version (à confirmer): ignore.
    if (error instanceof PlatformApiError && (error.status === 400 || error.status === 403)) return null;
    throw error;
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export const youtubeAdapter: PlatformAdapter = {
  platform: "youtube",
  authMethod: "google_oauth",
  capabilities: {
    ownContent: true,
    retentionCurve: true,
    impressions: true,
    trackedContent: true,
    discovery: true,
    metrics: ["vues engagées", "vues", "impressions", "taux de clic", "durée moyenne", "rétention", "abonnés gagnés"],
    limitations: [
      "Les impressions et le taux de clic par vidéo dépendent de la disponibilité des métriques dans l'API Analytics (à confirmer).",
      "La recherche de chaînes coûte 100 unités de quota par appel.",
    ],
  },
  isConfigured: () => hasEnv("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
  authorizationUrl(state, redirectUri) {
    const qs = new URLSearchParams({
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${qs}`;
  },
  async connect(code, redirectUri): Promise<ConnectResult> {
    const token = await fetchJson<GoogleToken>("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: requireEnv("GOOGLE_CLIENT_ID"),
        client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      label: "Google OAuth",
    });
    const tokens = toTokenSet(token);
    const res = await dataApi<{ items?: YtChannel[] }>(
      "channels",
      { part: "snippet,statistics,contentDetails", mine: "true", maxResults: "50" },
      { accessToken: tokens.accessToken },
    );
    return {
      tokens,
      accounts: (res.items ?? []).map((c) => {
        const info = channelInfo(c);
        return {
          externalId: c.id,
          handle: info.handle,
          displayName: info.displayName,
          accountType: "channel",
          channel: info,
          metadata: { uploadsPlaylistId: info.uploadsPlaylistId },
        };
      }),
    };
  },
  async refreshToken(refreshToken) {
    const token = await fetchJson<GoogleToken>("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: requireEnv("GOOGLE_CLIENT_ID"),
        client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
        grant_type: "refresh_token",
      }),
      label: "Google OAuth (rafraîchissement)",
    });
    return toTokenSet(token);
  },
  async listOwnContent(account: AccountRef, options = {}) {
    const playlist = (account.metadata.uploadsPlaylistId as string | undefined) ?? `UU${account.externalId.slice(2)}`;
    const ids = await listUploads(playlist, { maxPages: Math.ceil((options.max ?? 200) / 50), accessToken: account.accessToken });
    const videos = await fetchVideos(ids, { own: true, accessToken: account.accessToken });
    const items = videos.map(videoToItem);
    return options.since ? items.filter((i) => new Date(i.publishedAt) >= options.since!) : items;
  },
  async getOwnMetrics(account, externalIds) {
    const out = new Map<string, OwnMetrics>();
    for (const part of chunk(externalIds, 50)) {
      const common = {
        startDate: "2006-01-01",
        endDate: today(),
        dimensions: "video",
        filters: `video==${part.join(",")}`,
        maxResults: "200",
        sort: "-views",
      };
      const base = await tryAnalytics(
        {
          ...common,
          metrics:
            "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained",
        },
        account.accessToken,
      );
      for (const r of base ?? []) {
        out.set(String(r.video), {
          views: num(r.views),
          watchTimeMinutes: num(r.estimatedMinutesWatched),
          avgViewDurationS: num(r.averageViewDuration),
          avgViewPct: num(r.averageViewPercentage),
          likes: num(r.likes),
          comments: num(r.comments),
          shares: num(r.shares),
          subscribersGained: num(r.subscribersGained),
        });
      }
      // Engaged views (former view definition) — metric name à confirmer.
      const engaged = await tryAnalytics({ ...common, metrics: "engagedViews", sort: "-engagedViews" }, account.accessToken);
      for (const r of engaged ?? []) {
        const m = out.get(String(r.video)) ?? {};
        out.set(String(r.video), { ...m, engagedViews: num(r.engagedViews) });
      }
      // Impressions and CTR — availability per video à confirmer.
      const imp = await tryAnalytics(
        {
          ...common,
          metrics: "videoThumbnailImpressions,videoThumbnailImpressionsClickRate",
          sort: "-videoThumbnailImpressions",
        },
        account.accessToken,
      );
      for (const r of imp ?? []) {
        const m = out.get(String(r.video)) ?? {};
        const ctr = num(r.videoThumbnailImpressionsClickRate);
        out.set(String(r.video), {
          ...m,
          impressions: num(r.videoThumbnailImpressions),
          // API returns a percentage (à confirmer); stored as a ratio.
          impressionsCtr: ctr == null ? null : ctr > 1 ? ctr / 100 : ctr,
        });
      }
    }
    return out;
  },
  async getRetention(account, externalId): Promise<RetentionData | null> {
    const rows = await tryAnalytics(
      {
        startDate: "2006-01-01",
        endDate: today(),
        dimensions: "elapsedVideoTimeRatio",
        metrics: "audienceWatchRatio,relativeRetentionPerformance",
        filters: `video==${externalId}`,
      },
      account.accessToken,
    );
    if (!rows || rows.length === 0) return null;
    rows.sort((a, b) => Number(a.elapsedVideoTimeRatio) - Number(b.elapsedVideoTimeRatio));
    return {
      curve: rows.map((r) => Number(r.audienceWatchRatio)),
      relative: rows.map((r) => Number(r.relativeRetentionPerformance)),
    };
  },
  async resolveTrackedChannel(input) {
    const parsed = parseChannelInput(input);
    if (!parsed) return null;
    const res = await dataApi<{ items?: YtChannel[] }>("channels", {
      part: "snippet,statistics,contentDetails",
      ...(parsed.id ? { id: parsed.id } : { forHandle: parsed.handle! }),
    });
    const c = res.items?.[0];
    return c ? channelInfo(c) : null;
  },
  async listTrackedContent(channel) {
    const playlist = channel.uploadsPlaylistId ?? `UU${channel.externalId.slice(2)}`;
    const ids = await listUploads(playlist, { maxPages: 1 });
    return (await fetchVideos(ids)).map(videoToItem);
  },
  async getPublicStats(externalIds) {
    const out = new Map<string, PublicStats>();
    for (const part of chunk(externalIds, 50)) {
      const res = await dataApi<{ items?: YtVideo[] }>("videos", { part: "statistics", id: part.join(","), maxResults: "50" });
      for (const v of res.items ?? []) {
        out.set(v.id, {
          views: num(v.statistics?.viewCount) ?? 0,
          likes: num(v.statistics?.likeCount),
          comments: num(v.statistics?.commentCount),
          shares: null,
          saves: null,
        });
      }
    }
    return out;
  },
  quotaCost: (operation) => YOUTUBE_COSTS[operation] ?? 1,
};

/** Channel search (discovery): 100 quota units per call. */
export async function searchChannels(query: string): Promise<ChannelInfo[]> {
  const res = await dataApi<{ items?: { id?: { channelId?: string } }[] }>("search", {
    part: "snippet",
    q: query,
    type: "channel",
    maxResults: "10",
    relevanceLanguage: "fr",
  });
  const ids = (res.items ?? []).map((i) => i.id?.channelId).filter((x): x is string => Boolean(x));
  if (ids.length === 0) return [];
  const ch = await dataApi<{ items?: YtChannel[] }>("channels", { part: "snippet,statistics,contentDetails", id: ids.join(",") });
  return (ch.items ?? []).map(channelInfo);
}

export async function fetchDailyChannelMetrics(accessToken: string, startDate: string) {
  const rows = await tryAnalytics(
    {
      startDate,
      endDate: today(),
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      sort: "day",
    },
    accessToken,
  );
  const engaged = await tryAnalytics({ startDate, endDate: today(), dimensions: "day", metrics: "engagedViews", sort: "day" }, accessToken);
  const engagedByDay = new Map((engaged ?? []).map((r) => [String(r.day), num(r.engagedViews)]));
  return (rows ?? []).map((r) => ({
    day: String(r.day),
    views: num(r.views),
    engagedViews: engagedByDay.get(String(r.day)) ?? null,
    watchTimeMinutes: num(r.estimatedMinutesWatched),
    subscribersGained: num(r.subscribersGained),
    subscribersLost: num(r.subscribersLost),
  }));
}
