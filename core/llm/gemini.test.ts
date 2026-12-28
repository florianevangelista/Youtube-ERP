import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
vi.mock("@/core/quota", () => ({ consumeQuota: vi.fn() }));
vi.mock("@/core/config/env", () => ({ requireEnv: () => "test-key" }));

import { callGemini } from "./gemini";

afterEach(() => vi.unstubAllGlobals());

const call = () =>
  callGemini({ model: "gemini-test", system: "s", user: "u", video: { url: "https://www.youtube.com/watch?v=9hE5-98ZeCg", durationS: 1038 }, schema: z.object({ a: z.string() }), maxTokens: 100 });

function reply(body: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("sends the video with its type, required together with mediaProcessing", async () => {
  const fetchMock = reply({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "x", thought: true }, { text: '{"a":"b"}' }] } }] });
  const res = await call();
  expect(res.text).toBe('{"a":"b"}');
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).not.toContain("test-key");
  const part = JSON.parse(String(init.body)).contents[0].parts[0];
  expect(part).toEqual({
    fileData: { fileUri: "https://www.youtube.com/watch?v=9hE5-98ZeCg", mimeType: "video/mp4" },
    mediaProcessing: "STATIC",
    videoMetadata: { fps: 1 },
  });
});

it("reports a withheld answer as a refusal", async () => {
  reply({ candidates: [{ finishReason: "RECITATION" }] });
  expect((await call()).stopReason).toBe("refusal");
});
