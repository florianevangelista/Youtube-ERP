import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ZodType } from "zod";
import { requireEnv } from "@/core/config/env";
import { estimateCost, resolveModel, resolveVideoModel } from "@/core/config/models";
import { createAdminClient } from "@/core/db/admin";
import { RetryLaterError } from "@/core/jobs/types";
import { PROMPT_SCHEMAS, type PromptKey, type PromptOutput } from "@/prompts/schemas";
import { callGemini, type VideoInput } from "./gemini";
import { loadPrompt } from "./prompt-loader";
import { renderTemplate } from "./template";

export type PromptImage =
  | { kind: "url"; url: string }
  | { kind: "base64"; mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string };

export type RunPromptOptions = {
  module: string;
  brandId?: string | null;
  images?: PromptImage[];
  /** Video to watch: required by prompts of tier "video" (Gemini). */
  video?: VideoInput;
  /** Pin a prompt version (defaults to the latest file). */
  version?: number;
  maxTokens?: number;
};

export type RunPromptResult<K extends PromptKey> = {
  output: PromptOutput<K>;
  model: string;
  promptVersion: number;
  callId: string | null;
};

export class PromptFailedError extends Error {
  constructor(
    message: string,
    public readonly status: "invalid_output" | "refused" | "error",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "PromptFailedError";
  }
}

const SHARED_RULES = `Règles communes :
- N'invente jamais de fait, de chiffre ni de preuve. Sans donnée réelle, écris un emplacement entre crochets, par exemple [X clients].
- Les règles apprises marquées « confirmée » s'appliquent ; celles marquées « hypothèse » sont des pistes. Signale toute proposition qui s'en écarte volontairement.
- Réponds uniquement avec l'objet JSON demandé.`;

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: requireEnv("ANTHROPIC_API_KEY"), maxRetries: 3 });
  return client;
}

function supportsServerFallback(model: string): boolean {
  return /claude-(opus-5-5|opus-5\b|sonnet-5-5|fable-5)/.test(model);
}

type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };

async function callOnce(params: {
  model: string;
  system: string;
  user: string;
  images: PromptImage[];
  schema: ZodType;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens: number;
  retryNote?: string;
}): Promise<{ text: string; usage: Usage; stopReason: string | null }> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const img of params.images) {
    content.push(
      img.kind === "url"
        ? { type: "image", source: { type: "url", url: img.url } }
        : { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } },
    );
  }
  content.push({ type: "text", text: params.user });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }];
  if (params.retryNote) {
    messages.push({ role: "user", content: params.retryNote });
  }

  const format = zodOutputFormat(params.schema);
  const fallback = supportsServerFallback(params.model);
  const stream = anthropic().beta.messages.stream({
    model: params.model,
    max_tokens: params.maxTokens,
    // Stable context first (identity, platform knowledge): cached between calls.
    system: [{ type: "text", text: params.system, cache_control: { type: "ephemeral" } }],
    messages,
    output_config: { effort: params.effort, format: { type: "json_schema", schema: format.schema } },
    ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
  });
  const message = await stream.finalMessage();
  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const u = message.usage;
  return {
    text,
    stopReason: message.stop_reason,
    usage: {
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
    },
  };
}

function parseOutput<T>(schema: ZodType<T>, text: string): { ok: true; value: T } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "réponse qui n'est pas du JSON" };
  }
  const result = schema.safeParse(json);
  if (!result.success) return { ok: false, error: result.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, value: result.data };
}

/**
 * Single entry point for every model call (Claude, or Gemini for prompts that
 * watch a video): loads the versioned prompt file,
 * renders it, calls the configured model with a JSON schema, validates the
 * output with zod (one retry if invalid, then a visible error) and logs the
 * call in llm_calls.
 */
export async function runPrompt<K extends PromptKey>(
  key: K,
  vars: Record<string, unknown>,
  options: RunPromptOptions,
): Promise<RunPromptResult<K>> {
  const prompt = await loadPrompt(key, options.version);
  const schema = PROMPT_SCHEMAS[key] as unknown as ZodType<PromptOutput<K>>;
  const { tier } = prompt;
  const model = tier === "video" ? resolveVideoModel() : await resolveModel(tier);
  // Watching a video is long and metered: the calling job decides on retries.
  const maxAttempts = tier === "video" ? 1 : 2;
  const system = `${renderTemplate(prompt.system, vars)}\n\n${SHARED_RULES}`;
  const user = renderTemplate(prompt.user, vars);

  const started = Date.now();
  const total: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let attempts = 0;
  let status: "ok" | "invalid_output" | "refused" | "error" = "ok";
  let errorMessage: string | null = null;
  let output: PromptOutput<K> | null = null;
  let retryNote: string | undefined;
  let cause: unknown;

  try {
    while (attempts < maxAttempts && output === null) {
      attempts++;
      const maxTokens = options.maxTokens ?? prompt.maxTokens;
      let res: Awaited<ReturnType<typeof callOnce>>;
      if (tier === "video") {
        if (!options.video) throw new Error(`Le prompt ${key} a besoin d'une vidéo.`);
        res = await callGemini({ model, system, user, video: options.video, schema, maxTokens });
      } else {
        res = await callOnce({ model, system, user, images: options.images ?? [], schema, effort: prompt.effort, maxTokens, retryNote });
      }
      total.input += res.usage.input;
      total.output += res.usage.output;
      total.cacheRead += res.usage.cacheRead;
      total.cacheWrite += res.usage.cacheWrite;
      if (res.stopReason === "refusal") {
        status = "refused";
        errorMessage = tier === "video" ? "Gemini a refusé cette demande." : "Claude a refusé cette demande.";
        break;
      }
      const parsed = parseOutput(schema, res.text);
      if (parsed.ok) {
        output = parsed.value;
        status = "ok";
      } else {
        status = "invalid_output";
        errorMessage = `Sortie invalide (${parsed.error})${res.stopReason === "max_tokens" ? " : réponse tronquée" : ""}`;
        retryNote = `Ta réponse précédente était invalide (${parsed.error}). Renvoie uniquement l'objet JSON complet et conforme au schéma.`;
      }
    }
  } catch (error) {
    status = "error";
    errorMessage = error instanceof Error ? error.message : String(error);
    cause = error;
  }

  let callId: string | null = null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("llm_calls")
      .insert({
        module: options.module,
        model,
        prompt_key: key,
        prompt_version: prompt.version,
        status,
        input_tokens: total.input,
        output_tokens: total.output,
        cache_read_tokens: total.cacheRead,
        cache_write_tokens: total.cacheWrite,
        cost_estimate: estimateCost(model, total),
        duration_ms: Date.now() - started,
        attempts,
        error: errorMessage,
        brand_id: options.brandId ?? null,
      })
      .select("id")
      .single();
    callId = data?.id ?? null;
  } catch {
    // logging must never hide the actual result
  }

  // Quota or provider overload: the job queue postpones instead of failing.
  if (cause instanceof RetryLaterError) throw cause;
  if (output === null) {
    throw new PromptFailedError(
      `Échec du prompt ${key} : ${errorMessage ?? "erreur inconnue"}`,
      status === "ok" ? "error" : status,
      { cause },
    );
  }
  return { output, model, promptVersion: prompt.version, callId };
}
