/** Longest video analysed in one call: beyond, one worker run is not enough. */
export const MAX_VIDEO_SECONDS = 60 * 60;
/** Shorts and other brief videos: fast cuts and small on-screen text matter most. */
export const DETAILED_MAX_SECONDS = 180;

export type VideoSampling = { fps: number; resolution: "low" | "high" };

const AUDIO_TOKENS_PER_SECOND = 32;
const TOKENS_PER_FRAME = { low: 70, high: 280 };
/** Input size allowed to look closer at a video of up to about 15 minutes. */
const DETAIL_TOKENS = 100_000;
/** Input size never exceeded, however long the video is. */
const MAX_TOKENS = 200_000;

/** Frames per second that fit in a token budget, rounded down. */
function fpsWithin(budget: number, durationS: number, resolution: VideoSampling["resolution"]): number {
  return Math.floor(((budget / durationS - AUDIO_TOKENS_PER_SECOND) / TOKENS_PER_FRAME[resolution]) * 100) / 100;
}

/**
 * How closely to look at a video, for a bounded cost:
 * - up to 3 minutes: high resolution, 5 frames per second at most;
 * - up to about 10 minutes: 2 frames per second, then down to 1;
 * - beyond about half an hour: less than 1, so the input size stays bounded.
 * The audio, hence the transcript, is always complete.
 */
export function videoSampling(durationS: number): VideoSampling {
  if (durationS <= 0) return { fps: 1, resolution: "low" };
  if (durationS <= DETAILED_MAX_SECONDS) {
    return { fps: Math.min(5, fpsWithin(DETAIL_TOKENS, durationS, "high")), resolution: "high" };
  }
  const detailed = Math.min(2, fpsWithin(DETAIL_TOKENS, durationS, "low"));
  const bounded = Math.min(1, Math.max(0.1, fpsWithin(MAX_TOKENS, durationS, "low")));
  return { fps: Math.max(detailed, bounded), resolution: "low" };
}
