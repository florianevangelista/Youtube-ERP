import { describe, expect, it } from "vitest";
import { FieldError, safeAction } from "./action";
import { fmtDay, fmtDecimal } from "./format";
import { confidenceLabel, formatLabel, platformLabel } from "./labels";

describe("display helpers", () => {
  it("writes decimals with a French comma", () => {
    expect(fmtDecimal(0.914, 2)).toBe("0,91");
    expect(fmtDecimal(null)).toBe("—");
  });
  it("labels a calendar day without a timezone shift", () => {
    expect(fmtDay("2026-12-01")).toBe("1 déc.");
  });
  it("translates codes and keeps unknown ones", () => {
    expect([platformLabel("youtube"), formatLabel("short"), confidenceLabel("high"), platformLabel("x")]).toEqual(["YouTube", "Court", "élevée", "x"]);
  });
});

describe("safeAction", () => {
  it("reports the field of a FieldError", async () => {
    expect(await safeAction(async () => { throw new FieldError("shareA", "Invalide"); })).toEqual({ ok: false, error: "Invalide", field: "shareA" });
    expect(await safeAction(async () => { throw new Error("Autre"); })).toEqual({ ok: false, error: "Autre" });
  });
});
