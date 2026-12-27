/**
 * Minimal template renderer for prompt files.
 *   {{path.to.value}}   required value (error if missing)
 *   {{path.to.value?}}  optional value (empty string if missing)
 * Strings are inserted as is; other values are serialized as indented JSON.
 */
export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateError";
  }
}

function lookup(vars: Record<string, unknown>, path: string): unknown {
  let current: unknown = vars;
  for (const part of path.split(".")) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function formatValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value, null, 2);
}

export function renderTemplate(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)(\?)?\s*\}\}/g, (_match, path: string, optional?: string) => {
    const value = lookup(vars, path);
    if (value === undefined || value === null) {
      if (optional) return "";
      throw new TemplateError(`Variable de prompt manquante : ${path}`);
    }
    return formatValue(value);
  });
}

export type PromptFile = {
  key: string;
  version: number;
  /** "video": the prompt watches a video and runs on Gemini instead of Claude. */
  tier: "opus" | "sonnet" | "haiku" | "video";
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens: number;
  system: string;
  user: string;
};

/** Parses a prompt file: front matter (key: value lines) then <system> and <user> sections. */
export function parsePromptFile(source: string): PromptFile {
  const fm = source.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm || !fm[1]) throw new TemplateError("Fichier de prompt sans en-tête");
  const meta: Record<string, string> = {};
  for (const line of fm[1].split("\n")) {
    const m = line.match(/^([a-z_]+):\s*(.*)$/);
    if (m && m[1]) meta[m[1]] = (m[2] ?? "").trim();
  }
  const body = source.slice(fm[0].length);
  const system = body.match(/<system>\n?([\s\S]*?)\n?<\/system>/)?.[1];
  const user = body.match(/<user>\n?([\s\S]*?)\n?<\/user>/)?.[1];
  if (system === undefined || user === undefined) {
    throw new TemplateError(`Le prompt ${meta.key ?? "?"} doit contenir <system> et <user>`);
  }
  const tier = meta.tier as PromptFile["tier"];
  if (!["opus", "sonnet", "haiku", "video"].includes(tier)) throw new TemplateError(`Niveau de modèle invalide : ${meta.tier}`);
  const effort = (meta.effort ?? "medium") as PromptFile["effort"];
  return {
    key: meta.key ?? "",
    version: Number.parseInt(meta.version ?? "1", 10),
    tier,
    effort,
    maxTokens: Number.parseInt(meta.max_tokens ?? "8000", 10),
    system: system.trim(),
    user: user.trim(),
  };
}
