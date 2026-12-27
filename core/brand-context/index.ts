import "server-only";
import { createAdminClient } from "@/core/db/admin";
import { parseBrandSettings } from "@/core/brands/settings";
import { defaultTemplate, type TemplateBlock, type TemplateFormat } from "@/core/identities/format-templates";
import type { Platform } from "@/core/platforms/types";
import type { Stylometrics } from "@/core/analytics/stylometrics";
import type { VisualProfile, WritingProfile } from "@/prompts/schemas";
import { platformKnowledgeFor } from "./platform-knowledge";
import type { BrandContext, BrandContextNeed, ContextRule } from "./types";

export type { BrandContext, BrandContextNeed } from "./types";

/**
 * Brand brain: the single read path modules use for identity, templates,
 * rules, winners and platform knowledge. Cached in-process for a short time
 * and invalidated on writes (invalidateBrandContext).
 *
 * Callers must have checked access to the brand (requireBrandAccess) before:
 * this reads with the service role.
 */
const TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: Promise<BrandContext> }>();

export function invalidateBrandContext(brandId: string) {
  cache.delete(brandId);
}

const ALL_FORMATS: TemplateFormat[] = ["youtube_long", "short", "reel", "tiktok", "carousel"];

async function load(brandId: string): Promise<BrandContext> {
  const admin = createAdminClient();
  const [brandRes, identitiesRes, templatesRes, rulesRes, winnersRes, accountsRes] = await Promise.all([
    admin.from("brands").select("id, name, niche_description, language, settings").eq("id", brandId).single(),
    admin.from("identities").select("kind, version, profile, stylometrics").eq("brand_id", brandId).eq("active", true),
    admin.from("format_templates").select("id, format, name, blocks, words_per_minute").eq("brand_id", brandId).eq("is_default", true),
    admin
      .from("learned_rules")
      .select("id, scope, platform, format, statement, status, confidence, blended_effect, trait_key, source, niche_effect")
      .eq("brand_id", brandId)
      .neq("status", "rejected")
      .order("updated_at", { ascending: false })
      .limit(200),
    admin
      .from("library_items")
      .select("id, type, platform, title, content_text, tags")
      .eq("brand_id", brandId)
      .eq("is_winner", true)
      .order("updated_at", { ascending: false })
      .limit(30),
    admin.from("platform_accounts").select("id, platform, handle, display_name, status, channel_id").eq("brand_id", brandId).neq("status", "disconnected"),
  ]);
  if (brandRes.error || !brandRes.data) throw new Error(`Marque introuvable (${brandId})`);
  const b = brandRes.data;

  const writing = identitiesRes.data?.find((i) => i.kind === "writing");
  const visual = identitiesRes.data?.find((i) => i.kind === "visual");

  const formatTemplates: BrandContext["formatTemplates"] = {};
  for (const f of ALL_FORMATS) {
    const row = templatesRes.data?.find((t) => t.format === f);
    if (row) {
      formatTemplates[f] = {
        id: row.id,
        name: row.name,
        blocks: (row.blocks as unknown as TemplateBlock[]) ?? [],
        wordsPerMinute: row.words_per_minute,
      };
    } else {
      const d = defaultTemplate(f);
      formatTemplates[f] = { id: null, name: d.name, blocks: d.blocks, wordsPerMinute: null };
    }
  }

  const toRule = (r: NonNullable<typeof rulesRes.data>[number]): ContextRule => ({
    id: r.id,
    scope: r.scope,
    platform: r.platform,
    format: r.format,
    statement: r.statement,
    status: r.status as ContextRule["status"],
    confidence: r.confidence as ContextRule["confidence"],
    blendedEffect: r.blended_effect,
    traitKey: r.trait_key,
  });
  const rules = (rulesRes.data ?? []).map(toRule);
  const nicheTraits = (rulesRes.data ?? [])
    .filter((r) => r.source === "niche" && r.niche_effect != null)
    .sort((a, b2) => Math.abs(b2.niche_effect ?? 0) - Math.abs(a.niche_effect ?? 0))
    .slice(0, 40)
    .map(toRule);

  const accounts = (accountsRes.data ?? []).map((a) => ({
    id: a.id,
    platform: a.platform as Platform,
    handle: a.handle,
    displayName: a.display_name,
    status: a.status,
    channelId: a.channel_id,
  }));

  return {
    brandId,
    brand: {
      id: b.id,
      name: b.name,
      nicheDescription: b.niche_description,
      language: b.language,
      settings: parseBrandSettings(b.settings),
    },
    writingIdentity: writing
      ? {
          version: writing.version,
          profile: writing.profile as unknown as WritingProfile,
          stylometrics: (writing.stylometrics as unknown as Stylometrics) ?? null,
        }
      : null,
    visualIdentity: visual ? { version: visual.version, profile: visual.profile as unknown as VisualProfile } : null,
    formatTemplates,
    rules,
    winners: (winnersRes.data ?? []).map((w) => ({
      id: w.id,
      type: w.type,
      platform: w.platform,
      title: w.title,
      excerpt: w.content_text.slice(0, 600),
      tags: w.tags,
    })),
    platformKnowledge: platformKnowledgeFor([...new Set(accounts.map((a) => a.platform))]),
    accounts,
    nicheTraits,
  };
}

/**
 * Returns the brand context. `needs` documents what the caller uses (the
 * manifest's contextNeeds); the whole context is loaded once and cached.
 */
export async function getBrandContext(brandId: string, _needs?: BrandContextNeed[]): Promise<BrandContext> {
  const hit = cache.get(brandId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = load(brandId);
  cache.set(brandId, { at: Date.now(), value });
  value.catch(() => cache.delete(brandId));
  return value;
}

/** Rules relevant to a scope / platform / format, confirmed first. */
export function rulesFor(ctx: BrandContext, scopes: string[], platform?: string | null, format?: string | null): ContextRule[] {
  return ctx.rules
    .filter((r) => scopes.includes(r.scope))
    .filter((r) => !platform || !r.platform || r.platform === platform)
    .filter((r) => !format || !r.format || r.format === format)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "confirmed" ? -1 : 1))
    .slice(0, 30);
}

/** Text block of rules for prompts, with their status. */
export function rulesToPrompt(rules: ContextRule[]): string {
  if (rules.length === 0) return "Aucune règle apprise pour l'instant.";
  return rules
    .map((r) => `- [${r.status === "confirmed" ? "confirmée" : "hypothèse"}${r.platform ? `, ${r.platform}` : ""}] ${r.statement}`)
    .join("\n");
}

/** Text block of the writing identity for prompts. */
export function writingIdentityToPrompt(ctx: BrandContext): string {
  const w = ctx.writingIdentity;
  if (!w) return "Aucune identité d'écriture validée : écris de façon claire, directe et orale, en français.";
  const p = w.profile;
  const s = w.stylometrics;
  return [
    `Identité d'écriture v${w.version} : ${p.summary}`,
    `Ton : ${p.tone}. Persona : ${p.persona}. Registre : ${p.register}. Humour : ${p.humor}. Adresse : ${p.address}.`,
    s?.sentenceLength.mean ? `Longueur moyenne des phrases mesurée : ${s.sentenceLength.mean.toFixed(1)} mots.` : "",
    p.hookTypes.length ? `Accroches typiques : ${p.hookTypes.map((h) => `${h.type} (${h.description})`).join(" ; ")}` : "",
    p.recurringStructures.length ? `Structures récurrentes : ${p.recurringStructures.join(" ; ")}` : "",
    p.transitions.length ? `Transitions : ${p.transitions.join(" ; ")}` : "",
    `CTA : ${p.ctaStyle}`,
    p.signatureExpressions.length ? `Expressions signature : ${p.signatureExpressions.join(" ; ")}` : "",
    p.forbidden.length ? `Interdits : ${p.forbidden.join(" ; ")}` : "",
    p.rhythmRules.length ? `Rythme : ${p.rhythmRules.join(" ; ")}` : "",
    p.excerpts.length ? `Extraits représentatifs :\n${p.excerpts.map((e) => `« ${e} »`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function visualIdentityToPrompt(ctx: BrandContext): string {
  const v = ctx.visualIdentity;
  if (!v) return "Aucune identité visuelle validée.";
  const p = v.profile;
  return [
    `Identité visuelle v${v.version} : ${p.summary}`,
    `Palette : ${p.palette.map((c) => `${c.hex} (${c.role})`).join(", ")}`,
    `Typographie : ${p.typography.fonts.join(", ")} ; texte à l'écran : ${p.typography.onScreenTextStyle}`,
    `Cadrages : ${p.framing.join(", ")}`,
    `Miniatures : visages ${p.thumbnailStyle.faces}, émotion ${p.thumbnailStyle.emotion}, texte ${p.thumbnailStyle.textAmount}. ${p.thumbnailStyle.notes}`,
    `Montage : plan toutes les ${p.editingStyle.shotChangeEverySeconds ?? "?"} s, types ${p.editingStyle.shotTypes.join(", ")}, motion design ${p.editingStyle.motionDesign}, étalonnage ${p.editingStyle.grading}`,
    p.maxShotSeconds ? `Durée max d'un plan : ${p.maxShotSeconds} s` : "",
    p.recurringElements.length ? `Éléments récurrents : ${p.recurringElements.join(", ")}` : "",
    p.avoid.length ? `À éviter : ${p.avoid.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function winnersToPrompt(ctx: BrandContext, types: string[], max = 6): string {
  const list = ctx.winners.filter((w) => types.includes(w.type)).slice(0, max);
  if (list.length === 0) return "Aucune référence gagnante marquée.";
  return list.map((w) => `- ${w.title || "(sans titre)"} : ${w.excerpt.slice(0, 300)}`).join("\n");
}
