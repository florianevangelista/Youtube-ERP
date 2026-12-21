import { describe, expect, it } from "vitest";
import { allowedShotTypes, checkVisualPlan, spokenSeconds, toCsv } from "./visual-checks";

describe("visual checks", () => {
  it("maps resources to shot types", () => {
    expect(allowedShotTypes({ faceCamera: true, stockFootage: false, motionDesign: false, screenCaptures: true, illustrations: false }).sort()).toEqual(
      ["face_camera", "full_screen_text", "screen_capture"].sort(),
    );
  });

  it("estimates spoken duration", () => {
    expect(spokenSeconds("un deux trois quatre cinq", 150)).toBe(2);
    expect(spokenSeconds("", 150)).toBe(0);
  });

  it("flags unavailable resources, long shots and duration", () => {
    const res = checkVisualPlan(
      [
        { blockId: "hook", shotType: "face_camera", durationSeconds: 3 },
        { blockId: "hook", shotType: "face_camera", durationSeconds: 12 },
        { blockId: "body", shotType: "motion_design", durationSeconds: 5 },
      ],
      { allowed: ["face_camera", "full_screen_text"], maxShotSeconds: 10, targetSeconds: { min: 60, max: 90 } },
    );
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain("resource");
    expect(codes).toContain("too_long");
    expect(codes).toContain("hook_visual");
    expect(codes).toContain("duration");
    expect(res.totalSeconds).toBe(20);
    expect(res.shotChanges).toBe(1);
  });

  it("escapes CSV cells", () => {
    expect(toCsv([["a;b", 'say "hi"', null], [1, 2, 3]])).toBe('"a;b";"say ""hi""";\r\n1;2;3');
  });
});
