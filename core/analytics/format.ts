/**
 * YouTube does not flag Shorts in its API. Heuristic (to confirm): duration of
 * 3 minutes or less AND vertical format. When the dimensions are unknown, a
 * video of 60 s or less is considered a Short.
 */
export function detectYouTubeFormat(params: {
  durationS: number | null;
  width: number | null;
  height: number | null;
  isLive: boolean;
}): "long" | "short" | "live" {
  if (params.isLive) return "live";
  const d = params.durationS;
  if (d == null) return "long";
  const known = params.width != null && params.height != null && params.width > 0 && params.height > 0;
  if (known) return d <= 180 && params.height! > params.width! ? "short" : "long";
  return d <= 60 ? "short" : "long";
}

/** ISO 8601 duration (PT1H2M3S) to seconds. */
export function parseIsoDuration(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m;
  return Math.round(Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0));
}

/** Instagram media to the app's formats. */
export function instagramFormat(mediaType: string | null | undefined, productType: string | null | undefined): "reel" | "carousel" | "post" {
  if (productType === "REELS" || productType === "REEL") return "reel";
  if (mediaType === "CAROUSEL_ALBUM") return "carousel";
  if (mediaType === "VIDEO" && productType !== "FEED") return "reel";
  return "post";
}

/** Target metric for long YouTube videos: watch time per impression = CTR × average view duration. */
export function watchTimePerImpression(ctr: number | null, avgViewDurationS: number | null): number | null {
  if (ctr == null || avgViewDurationS == null) return null;
  const rate = ctr > 1 ? ctr / 100 : ctr;
  return rate * avgViewDurationS;
}
