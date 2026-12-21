import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePromptFile } from "@/core/llm/template";
import { listModules } from "@/core/modules/registry";
import { PROMPT_SCHEMAS } from "./schemas";

const dir = path.join(__dirname);
const files = readdirSync(dir).filter((f) => f.endsWith(".md"));

describe("prompt files", () => {
  it("each file parses and declares a key with a zod schema", () => {
    for (const f of files) {
      const p = parsePromptFile(readFileSync(path.join(dir, f), "utf8"));
      expect(f).toBe(`${p.key}.v${p.version}.md`);
      expect(Object.keys(PROMPT_SCHEMAS)).toContain(p.key);
      expect(p.system.length).toBeGreaterThan(20);
      expect(p.user.length).toBeGreaterThan(0);
      expect(p.maxTokens).toBeGreaterThan(0);
    }
  });

  it("every schema has a prompt file", () => {
    const keys = new Set(files.map((f) => f.replace(/\.v\d+\.md$/, "")));
    for (const k of Object.keys(PROMPT_SCHEMAS)) expect(keys).toContain(k);
  });

  it("module manifests only reference existing prompts", () => {
    for (const m of listModules()) for (const k of m.prompts) expect(Object.keys(PROMPT_SCHEMAS)).toContain(k);
  });
});

describe("prompt variables", () => {
  it("report prompts receive the computed data", () => {
    for (const key of ["report.weekly", "report.monthly"]) {
      const f = files.find((x) => x.startsWith(`${key}.v`))!;
      const p = parsePromptFile(readFileSync(path.join(dir, f), "utf8"));
      expect(p.user).toContain("{{data}}");
      expect(p.user).toContain("{{correction?}}");
    }
  });
});
