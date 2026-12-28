import { afterEach, beforeEach, expect, it, vi } from "vitest";

const env: Record<string, string> = { META_APP_ID: "app", META_APP_SECRET: "app-secret", META_CONFIG_ID: "cfg" };
vi.mock("@/core/quota", () => ({ consumeQuota: vi.fn() }));
vi.mock("@/core/config/env", () => ({
  requireEnv: (k: string) => env[k],
  serverEnv: () => ({ META_GRAPH_VERSION: "v27.0" }),
  hasEnv: (...keys: string[]) => keys.every((k) => env[k]),
}));

import { instagramAdapter } from "./adapter";

const REDIRECT = "https://studio.test/api/oauth/instagram/callback";
let calls: URL[] = [];

function meta(scopes: string[], token: Record<string, unknown> = { access_token: "tok" }) {
  const replies: Record<string, unknown> = {
    "/v27.0/oauth/access_token": token,
    "/v27.0/debug_token": { data: { scopes } },
    "/v27.0/me/assigned_instagram_accounts": { data: [{ id: "178", username: "studio", name: "Studio", followers_count: 12, media_count: 3 }] },
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url);
    calls.push(u);
    return u.pathname in replies ? Response.json(replies[u.pathname]) : Response.json({ error: { message: "unexpected" } }, { status: 400 });
  }));
}

beforeEach(() => void (calls = []));
afterEach(() => vi.unstubAllGlobals());

it("opens the login with the configuration, without listing permissions nor the secret", () => {
  const url = new URL(instagramAdapter.authorizationUrl("nonce", REDIRECT));
  expect(url.origin + url.pathname).toBe("https://www.facebook.com/v27.0/dialog/oauth");
  expect(Object.fromEntries(url.searchParams)).toEqual({ client_id: "app", config_id: "cfg", redirect_uri: REDIRECT, state: "nonce", response_type: "code", override_default_response_type: "true", prompt: "login" });
});

it("returns the accounts shared by the portfolio with a token that does not expire", async () => {
  meta(["instagram_basic", "instagram_manage_insights", "instagram_manage_messages"]);
  const res = await instagramAdapter.connect("code", REDIRECT);
  expect(calls[0]!.searchParams.get("redirect_uri")).toBe(REDIRECT);
  expect(res.tokens).toMatchObject({ accessToken: "tok", expiresAt: null });
  expect(res.accounts).toHaveLength(1);
  expect(res.accounts[0]).toMatchObject({ externalId: "178", handle: "studio", channel: { followerCount: 12, mediaCount: 3 } });
});

it("keeps the expiry date when Meta gives one", async () => {
  meta(["instagram_basic", "instagram_manage_insights"], { access_token: "tok", expires_in: 3600 });
  const { tokens } = await instagramAdapter.connect("code", REDIRECT);
  expect(tokens.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 3_500_000);
});

it("refuses a connection without access to the statistics", async () => {
  meta(["instagram_basic", "instagram_manage_messages"]);
  await expect(instagramAdapter.connect("code", REDIRECT)).rejects.toThrow("instagram_manage_insights");
  expect(calls).toHaveLength(2);
});

it("is not configured until the configuration identifier is set", () => {
  expect(instagramAdapter.isConfigured()).toBe(true);
  delete env.META_CONFIG_ID;
  expect(instagramAdapter.isConfigured()).toBe(false);
  env.META_CONFIG_ID = "cfg";
});
