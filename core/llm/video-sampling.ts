/** Longest video analysed in one call: beyond, one worker run is not enough. */
export const MAX_VIDEO_SECONDS = 60 * 60;

const TARGET_TOKENS = 200_000;
const TOKENS_PER_FRAME = 66;
const AUDIO_TOKENS_PER_SECOND = 32;

/**
 * Frames per second to sample. One per second (the provider's default) up to
 * about half an hour, then fewer so a long video keeps a bounded input size.
 * The audio, hence the transcript, is always complete.
 */
export function samplingFps(durationS: number): number {
  if (durationS <= 0) return 1;
  const fps = (TARGET_TOKENS / durationS - AUDIO_TOKENS_PER_SECOND) / TOKENS_PER_FRAME;
  return Math.min(1, Math.max(0.1, Math.floor(fps * 100) / 100));
}
