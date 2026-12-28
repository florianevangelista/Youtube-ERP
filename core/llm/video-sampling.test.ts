import { describe, expect, it } from "vitest";
import { DETAILED_MAX_SECONDS, MAX_VIDEO_SECONDS, videoSampling } from "./video-sampling";

const tokens = (durationS: number) => {
  const s = videoSampling(durationS);
  return durationS * (s.fps * (s.resolution === "high" ? 280 : 70) + 32);
};

describe("videoSampling", () => {
  it("looks closely at Shorts: high resolution, several frames per second", () => {
    expect(videoSampling(45)).toEqual({ fps: 5, resolution: "high" });
    const longest = videoSampling(DETAILED_MAX_SECONDS);
    expect(longest.resolution).toBe("high");
    expect(longest.fps).toBeGreaterThan(1.5);
  });
  it("doubles the frames of videos of a few minutes", () => {
    expect(videoSampling(5 * 60)).toEqual({ fps: 2, resolution: "low" });
  });
  it("keeps one frame per second for usual long videos", () => {
    expect(videoSampling(1038).fps).toBe(1);
    expect(videoSampling(30 * 60).fps).toBe(1);
  });
  it("samples very long videos less", () => {
    expect(videoSampling(MAX_VIDEO_SECONDS).fps).toBeLessThan(1);
    expect(videoSampling(100_000).fps).toBe(0.1);
    expect(videoSampling(0).fps).toBe(1);
  });
  it("never exceeds the input budgets", () => {
    for (let d = 5; d <= MAX_VIDEO_SECONDS; d += 5) {
      expect(tokens(d)).toBeLessThanOrEqual(200_000);
      if (d <= 10 * 60) expect(tokens(d)).toBeLessThanOrEqual(105_000);
    }
  });
});
