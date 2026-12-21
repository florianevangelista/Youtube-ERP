import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { parsePromptFile, type PromptFile } from "./template";

const PROMPTS_DIR = path.join(process.cwd(), "prompts");
const cache = new Map<string, PromptFile>();

/** Loads prompts/<key>.v<N>.md; the highest version wins unless one is pinned. */
export async function loadPrompt(key: string, version?: number): Promise<PromptFile> {
  const cacheKey = `${key}@${version ?? "latest"}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  let file: string;
  if (version) {
    file = `${key}.v${version}.md`;
  } else {
    const entries = await fs.readdir(PROMPTS_DIR);
    const prefix = `${key}.v`;
    const versions = entries
      .filter((f) => f.startsWith(prefix) && f.endsWith(".md"))
      .map((f) => Number.parseInt(f.slice(prefix.length, -3), 10))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => b - a);
    if (versions.length === 0) throw new Error(`Prompt introuvable : ${key}`);
    file = `${key}.v${versions[0]}.md`;
  }
  const source = await fs.readFile(path.join(PROMPTS_DIR, file), "utf8");
  const parsed = parsePromptFile(source);
  if (parsed.key !== key) throw new Error(`Le fichier ${file} déclare la clé ${parsed.key}`);
  cache.set(cacheKey, parsed);
  return parsed;
}
