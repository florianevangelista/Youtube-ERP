import "server-only";
import type { Platform, PlatformAdapter } from "@/core/platforms/types";
import { youtubeAdapter } from "./youtube/adapter";
import { instagramAdapter } from "./instagram/adapter";
import { tiktokAdapter, tiktokBusinessAdapter } from "./tiktok/adapter";

/**
 * Connector registry. The OAuth routes use the connector id in their URL
 * (/api/oauth/<id>/start). Adding a platform = a new adapter listed here.
 */
export const ADAPTERS: Record<string, PlatformAdapter> = {
  youtube: youtubeAdapter,
  instagram: instagramAdapter,
  tiktok: tiktokAdapter,
  "tiktok-business": tiktokBusinessAdapter,
};

export const CONNECTOR_LABELS: Record<string, string> = {
  youtube: "YouTube (Google)",
  instagram: "Instagram (Facebook Login)",
  tiktok: "TikTok (Login Kit)",
  "tiktok-business": "TikTok (compte Business)",
};

export function getAdapter(id: string): PlatformAdapter | undefined {
  return ADAPTERS[id];
}

export function getPlatformAdapter(platform: Platform): PlatformAdapter {
  return ADAPTERS[platform]!;
}

export function getAdapterByAuthMethod(method: PlatformAdapter["authMethod"]): PlatformAdapter {
  const found = Object.values(ADAPTERS).find((a) => a.authMethod === method);
  if (!found) throw new Error(`Connecteur inconnu : ${method}`);
  return found;
}
