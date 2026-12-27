import { describe, expect, it } from "vitest";
import { MAX_VIDEO_SECONDS, samplingFps } from "./video-sampling";

describe("samplingFps", () => {
  it("keeps one frame per second for usual lengths", () => {
    expect(samplingFps(45)).toBe(1);
    expect(samplingFps(20 * 60)).toBe(1);
  });
  it("samples long videos less, within the token target", () => {
    const fps = samplingFps(MAX_VIDEO_SECONDS);
    expect(fps).toBeLessThan(1);
    expect(MAX_VIDEO_SECONDS * (fps * 66 + 32)).toBeLessThanOrEqual(200_000);
  });
  it("never goes below the floor", () => {
    expect(samplingFps(100_000)).toBe(0.1);
    expect(samplingFps(0)).toBe(1);
  });
});
