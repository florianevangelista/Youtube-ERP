import { describe, expect, it } from "vitest";
import { checkThumbnailConcept, colorDistance, titleOverlap } from "./thumbnail-checks";

describe("thumbnail checks", () => {
  it("measures color distance", () => {
    expect(colorDistance("#000000", "#000")).toBe(0);
    expect(colorDistance("#ffffff", "#000000")).toBeCloseTo(441.67, 1);
    expect(colorDistance("nope", "#000")).toBeNull();
  });

  it("detects repetition of the title", () => {
    expect(titleOverlap("Budget épargne", "Mon budget et mon épargne en 2027")).toBe(1);
    expect(titleOverlap("Erreur fatale", "Mon budget en 2027")).toBe(0);
  });

  it("flags long text, repetition and off-palette colors", () => {
    const checks = checkThumbnailConcept({ text: "un deux trois quatre cinq six", title: null, colors: ["#00ff00"], palette: ["#ff0000"] });
    expect(checks.find((c) => c.code === "text_length")?.ok).toBe(false);
    expect(checks.find((c) => c.code === "palette")?.ok).toBe(false);
    const good = checkThumbnailConcept({ text: "Erreur fatale", title: "Mon budget", colors: ["#fe0101"], palette: ["#ff0000"] });
    expect(good.every((c) => c.ok)).toBe(true);
  });
});
