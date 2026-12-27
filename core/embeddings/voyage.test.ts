import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/core/config/env", () => ({ requireEnv: () => "test-key", serverEnv: () => ({}) }));

import { RetryLaterError } from "@/core/jobs/types";
import { embedTexts } from "./voyage";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("postpones the job when the calls-per-minute limit is reached", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
  const result = embedTexts(["a"]).catch((e: unknown) => e);
  await vi.runAllTimersAsync();
  const error = await result;
  expect(error).toBeInstanceOf(RetryLaterError);
  expect((error as Error).message).toContain("limite d'appels");
});
