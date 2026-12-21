import { countWords, splitSentences } from "@/core/embeddings/chunk";
import { countAddress, dominantAddress, tokenize } from "./stylometrics";
import { mean } from "./stats";

/**
 * Code checks run on a generated script: deviation from the identity
 * measures (sentence length, forbidden words, tu/vous), estimated duration
 * (about 150 words per minute, or the identity's rate) and remaining
 * placeholders in brackets.
 */
export const DEFAULT_WPM = 150;

export type ScriptCheckInput = {
  spokenText: string;
  format: "short" | "long";
  identity?: {
    sentenceLengthMean?: number | null;
    address?: "tu" | "vous" | "mixte" | "aucun" | null;
    forbidden?: string[];
    wordsPerMinute?: number | null;
  };
  targetSeconds?: { min: number; max: number } | null;
};

export type ScriptCheckIssue = { code: string; severity: "info" | "warning" | "error"; message: string };

export type ScriptCheckResult = {
  wordCount: number;
  estimatedSeconds: number;
  wordsPerMinute: number;
  sentenceLengthMean: number | null;
  longSentences: string[];
  address: "tu" | "vous" | "mixte" | "aucun";
  forbiddenFound: string[];
  placeholders: string[];
  issues: ScriptCheckIssue[];
};

export function findPlaceholders(text: string): string[] {
  return [...new Set(text.match(/\[[^\]\n]{1,80}\]/g) ?? [])];
}

export function findForbidden(text: string, forbidden: string[]): string[] {
  const lower = ` ${tokenize(text).join(" ")} `;
  return forbidden.filter((f) => {
    const needle = tokenize(f).join(" ");
    return needle.length > 0 && lower.includes(` ${needle} `);
  });
}

export function defaultTargetSeconds(format: "short" | "long"): { min: number; max: number } {
  return format === "short" ? { min: 30, max: 60 } : { min: 300, max: 1200 };
}

export function checkScript(input: ScriptCheckInput): ScriptCheckResult {
  const wpm = input.identity?.wordsPerMinute && input.identity.wordsPerMinute > 60 ? input.identity.wordsPerMinute : DEFAULT_WPM;
  const wordCount = countWords(input.spokenText);
  const estimatedSeconds = Math.round((wordCount / wpm) * 60);
  const sentences = splitSentences(input.spokenText);
  const lengths = sentences.map(countWords).filter((n) => n > 0);
  const sentenceLengthMean = mean(lengths);
  const addr = countAddress(input.spokenText);
  const address = dominantAddress(addr.tu, addr.vous);
  const forbiddenFound = findForbidden(input.spokenText, input.identity?.forbidden ?? []);
  const placeholders = findPlaceholders(input.spokenText);
  const issues: ScriptCheckIssue[] = [];

  const target = input.targetSeconds ?? defaultTargetSeconds(input.format);
  if (estimatedSeconds < target.min * 0.85) {
    issues.push({ code: "too_short", severity: "warning", message: `Durée estimée ${estimatedSeconds} s, sous la cible (${target.min}-${target.max} s).` });
  } else if (estimatedSeconds > target.max * 1.15) {
    issues.push({ code: "too_long", severity: "warning", message: `Durée estimée ${estimatedSeconds} s, au-dessus de la cible (${target.min}-${target.max} s).` });
  }

  const refMean = input.identity?.sentenceLengthMean;
  const longThreshold = refMean ? Math.max(12, Math.round(refMean * 1.8)) : 25;
  const longSentences = sentences.filter((s) => countWords(s) > longThreshold);
  if (refMean && sentenceLengthMean && sentenceLengthMean > refMean * 1.3) {
    issues.push({
      code: "sentences_long",
      severity: "warning",
      message: `Phrases plus longues que l'identité : ${sentenceLengthMean.toFixed(1)} mots en moyenne contre ${refMean.toFixed(1)}.`,
    });
  }
  if (longSentences.length > 0) {
    issues.push({ code: "long_sentences", severity: "info", message: `${longSentences.length} phrase(s) de plus de ${longThreshold} mots.` });
  }

  const expected = input.identity?.address;
  if (expected && (expected === "tu" || expected === "vous") && address !== "aucun" && address !== expected) {
    issues.push({ code: "address", severity: "error", message: `L'identité utilise le ${expected === "tu" ? "tutoiement" : "vouvoiement"}, le script utilise « ${address} ».` });
  }
  if (forbiddenFound.length > 0) {
    issues.push({ code: "forbidden", severity: "error", message: `Mots ou tournures interdits : ${forbiddenFound.join(", ")}.` });
  }
  if (placeholders.length > 0) {
    issues.push({ code: "placeholders", severity: "info", message: `${placeholders.length} emplacement(s) à compléter.` });
  }
  if (/lock-?in zone/i.test(input.spokenText)) {
    issues.push({ code: "jargon", severity: "error", message: "Jargon de formule dans le texte parlé (« lock-in zone »)." });
  }

  return {
    wordCount,
    estimatedSeconds,
    wordsPerMinute: wpm,
    sentenceLengthMean,
    longSentences,
    address,
    forbiddenFound,
    placeholders,
    issues,
  };
}
