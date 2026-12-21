import type { BrandSettings } from "@/core/brands/settings";
import type { Platform } from "@/core/platforms/types";
import type { TemplateBlock, TemplateFormat } from "@/core/identities/format-templates";
import type { VisualProfile, WritingProfile } from "@/prompts/schemas";
import type { Stylometrics } from "@/core/analytics/stylometrics";

/** Pieces of the brand brain a module can ask for. */
export type BrandContextNeed =
  | "brand"
  | "writingIdentity"
  | "visualIdentity"
  | "formatTemplates"
  | "rules"
  | "winners"
  | "platformKnowledge"
  | "accounts"
  | "nicheTraits";

export type ContextRule = {
  id: string;
  scope: string;
  platform: string | null;
  format: string | null;
  statement: string;
  status: "hypothesis" | "confirmed" | "rejected";
  confidence: "low" | "medium" | "high";
  blendedEffect: number | null;
  traitKey: string | null;
};

export type ContextWinner = {
  id: string;
  type: string;
  platform: string | null;
  title: string;
  excerpt: string;
  tags: string[];
};

export type ContextAccount = {
  id: string;
  platform: Platform;
  handle: string | null;
  displayName: string | null;
  status: string;
  channelId: string | null;
};

export type BrandContext = {
  brandId: string;
  brand: { id: string; name: string; nicheDescription: string; language: string; settings: BrandSettings };
  writingIdentity: { version: number; profile: WritingProfile; stylometrics: Stylometrics | null } | null;
  visualIdentity: { version: number; profile: VisualProfile } | null;
  formatTemplates: Partial<Record<TemplateFormat, { id: string | null; name: string; blocks: TemplateBlock[]; wordsPerMinute: number | null }>>;
  rules: ContextRule[];
  winners: ContextWinner[];
  platformKnowledge: string;
  accounts: ContextAccount[];
  /** Niche traits with the strongest lift (from learned_rules of source niche). */
  nicheTraits: ContextRule[];
};
