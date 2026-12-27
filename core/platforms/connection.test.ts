import { describe, expect, it } from "vitest";
import { chooseAccount, type LinkedAccount } from "./connection";

const candidate = (externalId: string, handle: string | null = externalId) => ({ externalId, handle, name: externalId });
const link = (over: Partial<LinkedAccount>): LinkedAccount => ({
  id: "acc", brandId: "A", externalId: "UC1", authMethod: "google_oauth", status: "active", handle: "UC1", name: "UC1", ...over,
});
const choose = (candidates: ReturnType<typeof candidate>[], linked: LinkedAccount[] = [], authMethod = "google_oauth") =>
  chooseAccount({ brandId: "A", authMethod, candidates, linked });

describe("chooseAccount", () => {
  it("accepts the first account of a brand", () => {
    expect(choose([candidate("UC1")])).toEqual({ ok: true, externalId: "UC1", moveAccountId: null });
  });

  it("refuses a second account while one is connected, even expired", () => {
    expect(choose([candidate("UC2")], [link({})]).ok).toBe(false);
    expect(choose([candidate("UC2")], [link({ status: "expired" })]).ok).toBe(false);
  });

  it("reconnects the same account, alone or among others", () => {
    expect(choose([candidate("UC2"), candidate("UC1")], [link({ status: "expired" })])).toEqual({ ok: true, externalId: "UC1", moveAccountId: null });
  });

  it("accepts another account once the first is disconnected", () => {
    expect(choose([candidate("UC2")], [link({ status: "disconnected" })])).toEqual({ ok: true, externalId: "UC2", moveAccountId: null });
  });

  it("refuses an account live in another brand and moves a disconnected one", () => {
    expect(choose([candidate("UC1")], [link({ brandId: "B" })]).ok).toBe(false);
    expect(choose([candidate("UC1")], [link({ brandId: "B", status: "disconnected" })])).toEqual({ ok: true, externalId: "UC1", moveAccountId: "acc" });
  });

  it("with several accounts, keeps the only free one and refuses to guess", () => {
    expect(choose([candidate("UC1"), candidate("UC2")], [link({ brandId: "B" })])).toEqual({ ok: true, externalId: "UC2", moveAccountId: null });
    expect(choose([candidate("UC1"), candidate("UC2")]).ok).toBe(false);
  });

  it("allows the second TikTok connector for the same profile only", () => {
    const login = link({ authMethod: "tiktok_login_kit", externalId: "t1", handle: "@Marque" });
    expect(choose([candidate("b1", "marque")], [login], "tiktok_business").ok).toBe(true);
    expect(choose([candidate("b2", "autre")], [login], "tiktok_business").ok).toBe(false);
  });
});
