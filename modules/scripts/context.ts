import "server-only";
import { getBrandContext, rulesFor, rulesToPrompt, writingIdentityToPrompt } from "@/core/brand-context";
import { platformKnowledgeFor } from "@/core/brand-context/platform-knowledge";
import { libraryExamples } from "@/core/library/service";
import { LOCK_IN_TABLE, PREPARATION_RULES, templateFormatFor } from "@/core/identities/format-templates";
import { checkScript, defaultTargetSeconds, DEFAULT_WPM } from "@/core/analytics/script-checks";
import type { ContentItem } from "@/core/contents/service";
import type { Platform } from "@/core/platforms/types";
import type { ScriptBlock } from "@/prompts/schemas";

export type ScriptSections = {
  stage: "prep" | "draft" | "rewritten" | "edited" | "final" | "transformed";
  prep?: unknown;
  prepNotes?: string;
  blocks?: ScriptBlock[];
  hookVariants?: { hook: string; lockIn: string; method: string }[];
  placeholders?: string[];
  checks?: ReturnType<typeof checkScript>;
  platform?: string;
  format?: string;
};

export function spokenText(blocks: ScriptBlock[]): string {
  return blocks.map((b) => b.spoken.trim()).filter(Boolean).join("\n\n");
}

export function scriptToPrompt(blocks: ScriptBlock[]): string {
  return blocks
    .map((b) => `[${b.id}] ${b.name}\nTexte : ${b.spoken}\nVisuel : ${b.visual}\nÀ l'écran : ${b.onScreen}${b.technique ? `\nTechnique : ${b.technique}` : ""}`)
    .join("\n\n");
}

/** Variables shared by every script prompt, built from the brand brain. */
export async function scriptVars(brandId: string, content: ContentItem, opts: { platform?: string; format?: "short" | "long" } = {}) {
  const ctx = await getBrandContext(brandId, ["brand", "writingIdentity", "formatTemplates", "rules", "platformKnowledge"]);
  const platform = opts.platform ?? content.target_platforms[0] ?? "youtube";
  const format = opts.format ?? (content.format as "short" | "long");
  const tf = templateFormatFor(format, platform);
  const tpl = ctx.formatTemplates[tf]!;
  const target = content.brief.targetSeconds ?? defaultTargetSeconds(format);
  const wpm = tpl.wordsPerMinute ?? ctx.writingIdentity?.stylometrics?.wordsPerMinute ?? DEFAULT_WPM;
  const template = tpl.blocks
    .map((b) => `${b.id} — ${b.name} (${b.role}${b.targetSeconds ? `, ≈ ${b.targetSeconds} s` : ""}) : ${b.rules.join(" ")}`)
    .join("\n");
  const examples = await libraryExamples(brandId, `${content.working_title} ${content.brief.topic ?? ""}`, ["script", "hook"], 4);
  return {
    ctx,
    platform,
    format,
    templateBlocks: tpl.blocks,
    wpm,
    target,
    vars: {
      brandName: ctx.brand.name,
      niche: ctx.brand.nicheDescription || "(non renseignée)",
      platform,
      format: format === "long" ? "format long" : "format court",
      targetSeconds: `${target.min} à ${target.max} s`,
      wordsTarget: `${Math.round((target.min * wpm) / 60)} à ${Math.round((target.max * wpm) / 60)}`,
      writingIdentity: writingIdentityToPrompt(ctx),
      template,
      rules: rulesToPrompt(rulesFor(ctx, ["script", "hook"], platform, format)),
      examples,
      platformKnowledge: platformKnowledgeFor([platform as Platform]),
      preparationRules: PREPARATION_RULES.map((r) => `- ${r}`).join("\n"),
      lockInTable: LOCK_IN_TABLE.map((r) => `- ${r.risk} → ${r.method} (${r.label})`).join("\n"),
      workingTitle: content.working_title,
      brief: content.brief,
    },
  };
}

export function runChecks(blocks: ScriptBlock[], format: "short" | "long", ctx: Awaited<ReturnType<typeof scriptVars>>["ctx"], target: { min: number; max: number }, wpm: number) {
  const w = ctx.writingIdentity;
  return checkScript({
    spokenText: spokenText(blocks),
    format,
    identity: {
      sentenceLengthMean: w?.stylometrics?.sentenceLength.mean ?? null,
      address: w?.profile.address ?? null,
      forbidden: w?.profile.forbidden ?? [],
      wordsPerMinute: wpm,
    },
    targetSeconds: target,
  });
}
