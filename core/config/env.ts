import "server-only";
import { z } from "zod";

/**
 * Server environment. Values are optional at boot so the app can run before
 * every platform is configured; features call requireEnv() for what they need
 * and get a clear French error when a variable is missing.
 */
const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optional,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optional,
  SUPABASE_SERVICE_ROLE_KEY: optional,
  APP_URL: optional,
  TOKEN_ENCRYPTION_KEY: optional,
  ANTHROPIC_API_KEY: optional,
  VOYAGE_API_KEY: optional,
  VOYAGE_MODEL: optional,
  CLAUDE_MODEL_OPUS: optional,
  CLAUDE_MODEL_SONNET: optional,
  CLAUDE_MODEL_HAIKU: optional,
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: optional,
  GEMINI_DAILY_VIDEO_MINUTES: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  GOOGLE_API_KEY: optional,
  YOUTUBE_DAILY_QUOTA: optional,
  YOUTUBE_QUOTA_SAFETY_MARGIN: optional,
  YOUTUBE_SEARCH_DAILY_LIMIT: optional,
  META_APP_ID: optional,
  META_APP_SECRET: optional,
  META_CONFIG_ID: optional,
  META_GRAPH_VERSION: optional,
  INSTAGRAM_DAILY_CALL_LIMIT: optional,
  TIKTOK_CLIENT_KEY: optional,
  TIKTOK_CLIENT_SECRET: optional,
  TIKTOK_BUSINESS_APP_ID: optional,
  TIKTOK_BUSINESS_SECRET: optional,
  CRON_SECRET: optional,
});

export type ServerEnv = z.infer<typeof envSchema>;
export type EnvKey = keyof ServerEnv;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (!cached) cached = envSchema.parse(process.env);
  return cached;
}

/** Test helper: forget the parsed environment. */
export function resetEnvCache() {
  cached = null;
}

export class MissingEnvError extends Error {
  constructor(public readonly key: string) {
    super(`Configuration manquante : la variable d'environnement ${key} n'est pas définie.`);
    this.name = "MissingEnvError";
  }
}

export function requireEnv(key: EnvKey): string {
  const value = serverEnv()[key];
  if (!value) throw new MissingEnvError(key);
  return value;
}

export function hasEnv(...keys: EnvKey[]): boolean {
  const env = serverEnv();
  return keys.every((k) => Boolean(env[k]));
}

export function intEnv(key: EnvKey, fallback: number): number {
  const raw = serverEnv()[key];
  const n = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
}

/** Public base URL of the app, used for OAuth redirect URIs. */
export function appUrl(): string {
  const env = serverEnv();
  const fromVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = env.APP_URL ?? (fromVercel ? `https://${fromVercel}` : "http://localhost:3000");
  return url.replace(/\/+$/, "");
}
