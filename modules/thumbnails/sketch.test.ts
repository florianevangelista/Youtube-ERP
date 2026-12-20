import { describe, expect, it } from "vitest";
import { conceptSketchSvg } from "./sketch";

describe("conceptSketchSvg", () => {
  it("renders shapes, escapes text and ignores invalid colors", () => {
    const svg = conceptSketchSvg({
      text: "<b>",
      layout: [
        { type: "face", label: "Moi", x: 5, y: 10, w: 40, h: 80, color: "#fcd34d" },
        { type: "text", label: "A & B", x: 50, y: 20, w: 45, h: 30, color: "javascript:alert(1)" },
      ],
    });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("A &amp; B");
    expect(svg).not.toContain("javascript");
    expect(svg).toContain("ellipse");
  });
});
