import "server-only";
import { z, type ZodType } from "zod";
import { requireEnv } from "@/core/config/env";
import { fetchJson } from "@/core/platforms/http";
import { consumeQuota } from "@/core/quota";
import { videoSampling } from "./video-sampling";

/**
 * Gemini API client, used only for what Claude cannot do: watch a public
 * YouTube video from its URL (official feature, in preview).
 * https://aistudio.google.com/docs/video-understanding
 */
const API = "https://generativelanguage.googleapis.com/v1beta";
// The worker route may run for 300 s and starts jobs during its first 50 s.
const TIMEOUT_MS = 235_000;

export type VideoInput = { url: string; durationS: number };

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number };
};

/** Finish reasons meaning the provider withheld the answer (e.g. verbatim protected content). */
const REFUSALS = new Set(["RECITATION", "SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"]);

export async function callGemini(params: {
  model: string;
  system: string;
  user: string;
  video: VideoInput;
  schema: ZodType;
  maxTokens: number;
}): Promise<{ text: string; usage: { input: number; output: number; cacheRead: number; cacheWrite: number }; stopReason: string | null }> {
  const key = requireEnv("GEMINI_API_KEY");
  await consumeQuota("gemini_video", Math.max(1, Math.ceil(params.video.durationS / 60)));
  const schema = z.toJSONSchema(params.schema) as Record<string, unknown>;
  delete schema.$schema;
  const sampling = videoSampling(params.video.durationS);
  const res = await fetchJson<GeminiResponse>(`${API}/models/${encodeURIComponent(params.model)}:generateContent`, {
    method: "POST",
    label: "Gemini",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: params.system }] },
      contents: [
        {
          role: "user",
          parts: [
            {
              // The type is required as soon as mediaProcessing is set.
              fileData: { fileUri: params.video.url, mimeType: "video/mp4" },
              // Explicit: videoMetadata is only accepted with static processing.
              mediaProcessing: "STATIC",
              videoMetadata: { fps: sampling.fps },
            },
            { text: params.user },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: params.maxTokens,
        mediaResolution: sampling.resolution === "high" ? "MEDIA_RESOLUTION_HIGH" : "MEDIA_RESOLUTION_LOW",
        thinkingConfig: { thinkingLevel: "LOW" },
        responseFormat: { text: { mimeType: "APPLICATION_JSON", schema } },
      },
    }),
  });
  const candidate = res.candidates?.[0];
  const finish = candidate?.finishReason ?? null;
  const refused = Boolean(res.promptFeedback?.blockReason) || (finish !== null && REFUSALS.has(finish));
  const u = res.usageMetadata ?? {};
  const cached = u.cachedContentTokenCount ?? 0;
  return {
    text: (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join(""),
    stopReason: refused ? "refusal" : finish === "MAX_TOKENS" ? "max_tokens" : finish,
    usage: {
      input: Math.max(0, (u.promptTokenCount ?? 0) - cached),
      output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
      cacheRead: cached,
      cacheWrite: 0,
    },
  };
}
