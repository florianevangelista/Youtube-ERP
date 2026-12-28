/**
 * Contract every platform connector implements (platforms/<platform>/adapter.ts).
 * Adding LinkedIn or X later = writing a new adapter; the rest of the app reads
 * `capabilities` to decide what to show.
 */
export type Platform = "youtube" | "instagram" | "tiktok";

export const PLATFORMS: Platform[] = ["youtube", "instagram", "tiktok"];

export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
};

export type VideoFormat = "long" | "short" | "live" | "reel" | "tiktok" | "carousel" | "post";

export type Capabilities = {
  /** Own content and per-video metrics. */
  ownContent: boolean;
  /** Retention curve per video. */
  retentionCurve: boolean;
  /** Impressions and click-through rate. */
  impressions: boolean;
  /** Public stats of competitor accounts. */
  trackedContent: boolean;
  /** Channel discovery by search. */
  discovery: boolean;
  /** Metrics available for own content (for the UI). */
  metrics: string[];
  /** Limitations shown to the user. */
  limitations: string[];
};

export type OwnContentItem = {
  externalId: string;
  title: string;
  description: string;
  publishedAt: string;
  durationS: number | null;
  format: VideoFormat;
  thumbnailUrl: string | null;
  permalink: string | null;
  width: number | null;
  height: number | null;
  raw: Record<string, unknown>;
  stats: PublicStats;
};

export type PublicStats = {
  views: number;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type OwnMetrics = {
  views?: number | null;
  impressions?: number | null;
  impressionsCtr?: number | null;
  engagedViews?: number | null;
  watchTimeMinutes?: number | null;
  avgViewDurationS?: number | null;
  avgViewPct?: number | null;
  reach?: number | null;
  avgWatchTimeS?: number | null;
  totalWatchTimeS?: number | null;
  skipRate?: number | null;
  fullWatchRate?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  reposts?: number | null;
  subscribersGained?: number | null;
  trafficSources?: Record<string, number> | null;
};

export type RetentionData = { curve: number[]; relative: number[] | null };

export type ChannelInfo = {
  externalId: string;
  handle: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  followerCount: number | null;
  mediaCount: number | null;
  uploadsPlaylistId?: string | null;
  metadata?: Record<string, unknown>;
};

export type TokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  refreshExpiresAt: Date | null;
  scopes: string[];
};

export type ConnectResult = {
  tokens: TokenSet;
  accounts: {
    externalId: string;
    handle: string | null;
    displayName: string | null;
    accountType: string | null;
    channel: ChannelInfo;
    metadata: Record<string, unknown>;
  }[];
};

export type AccountRef = {
  platformAccountId: string;
  externalId: string;
  metadata: Record<string, unknown>;
  accessToken: string;
};

export interface PlatformAdapter {
  platform: Platform;
  /** facebook_login = Facebook Login for Business, which Meta's unified login is built on. */
  authMethod: "google_oauth" | "facebook_login" | "tiktok_login_kit" | "tiktok_business";
  capabilities: Capabilities;
  /** Whether the environment variables needed to connect are set. */
  isConfigured(): boolean;
  /** URL to start the OAuth flow. */
  authorizationUrl(state: string, redirectUri: string): string;
  /** Exchanges the OAuth code and lists the accounts it gives access to. */
  connect(code: string, redirectUri: string): Promise<ConnectResult>;
  refreshToken(refreshToken: string): Promise<TokenSet>;
  listOwnContent(account: AccountRef, options?: { since?: Date; max?: number }): Promise<OwnContentItem[]>;
  getOwnMetrics(account: AccountRef, externalIds: string[]): Promise<Map<string, OwnMetrics>>;
  getRetention?(account: AccountRef, externalId: string): Promise<RetentionData | null>;
  /** Resolves a handle or URL of a competitor channel. */
  resolveTrackedChannel?(input: string, account?: AccountRef): Promise<ChannelInfo | null>;
  listTrackedContent?(channel: ChannelInfo, account?: AccountRef): Promise<OwnContentItem[]>;
  getPublicStats?(externalIds: string[]): Promise<Map<string, PublicStats>>;
  /** Quota units an operation costs (for api_usage). */
  quotaCost(operation: string): number;
}
