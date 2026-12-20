import { describe, expect, it } from "vitest";
import { chunkText, countWords } from "@/core/embeddings/chunk";
import { computeStylometrics, dominantAddress } from "./stylometrics";
import { checkScript, findPlaceholders } from "./script-checks";
import { extractNumbers, verifyNumbers } from "./numbers";
import { alignBlocks, detectEvents, initialRetention } from "./retention";
import { fitRidge, knnPredict, nearDuplicates, pairwiseAccuracy, ridgePredict, selectDiverseTop, filterTitle } from "./titles";
import { detectYouTubeFormat, parseIsoDuration, watchTimePerImpression } from "./format";
import { compactDiff, diffStats, diffWords } from "./text-diff";
import { renderTemplate, parsePromptFile } from "@/core/llm/template";
import { retryDelaySeconds } from "@/core/jobs/backoff";
import { quotaDay, nextQuotaReset } from "@/core/quota/time";

describe("chunking", () => {
  it("keeps hooks as one passage", () => {
    expect(chunkText("Une accroche. Deux phrases.", "hook")).toHaveLength(1);
  });
  it("splits scripts by sections and merges tiny paragraphs", () => {
    const text = "# Intro\nBonjour à tous.\n\n# Point 1\n" + "Mot ".repeat(100) + "\n\nCourt.";
    const chunks = chunkText(text, "script");
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.join(" ")).toContain("Court.");
  });
  it("splits very long paragraphs on sentences", () => {
    const long = Array.from({ length: 60 }, (_, i) => `Phrase numéro ${i} avec quelques mots de plus.`).join(" ");
    const chunks = chunkText(long, "script", { maxWords: 100 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => countWords(c) <= 110)).toBe(true);
  });
});

describe("stylometrics", () => {
  it("measures sentences, questions and address", () => {
    const s = computeStylometrics([
      { text: "Tu veux progresser ? Alors écoute bien. Ton problème, c'est la régularité !", format: "short", durationS: 10 },
      { text: "Tu sais quoi ? Ta méthode ne marche pas. Je vais te montrer pourquoi.", format: "short" },
    ]);
    expect(s.textCount).toBe(2);
    expect(s.questionShare).toBeCloseTo(2 / 6);
    expect(s.exclamationShare).toBeCloseTo(1 / 6);
    expect(s.address.dominant).toBe("tu");
    expect(s.wordsPerMinute).toBeGreaterThan(0);
    expect(dominantAddress(1, 1)).toBe("mixte");
  });
});

describe("script checks", () => {
  it("estimates duration at 150 wpm and finds placeholders and forbidden words", () => {
    const text = `${"mot ".repeat(150)} Nous avons aidé [X clients]. C'est littéralement incroyable.`;
    const r = checkScript({ spokenText: text, format: "short", identity: { forbidden: ["littéralement"], address: "tu" } });
    expect(r.estimatedSeconds).toBeGreaterThanOrEqual(60);
    expect(r.placeholders).toEqual(["[X clients]"]);
    expect(r.forbiddenFound).toEqual(["littéralement"]);
    expect(r.issues.some((i) => i.code === "forbidden")).toBe(true);
  });
  it("flags formula jargon", () => {
    const r = checkScript({ spokenText: "Bienvenue dans la lock-in zone.", format: "short" });
    expect(r.issues.some((i) => i.code === "jargon")).toBe(true);
    expect(findPlaceholders("rien")).toEqual([]);
  });
});

describe("number verification", () => {
  it("extracts French formatted numbers", () => {
    const n = extractNumbers("12 345 vues, 4,5 % de clic, 3× la médiane, 12k abonnés");
    expect(n.map((x) => x.value)).toEqual([12345, 4.5, 3, 12000]);
  });
  it("accepts numbers present in the data, rejects invented ones", () => {
    const data = { views: 12345, ctr: 0.045, ratio: 3.02, followers: 12000 };
    expect(verifyNumbers("12 345 vues, CTR 4,5 %, 3,0× la médiane", data).ok).toBe(true);
    const bad = verifyNumbers("La vidéo a fait 99 999 vues", data);
    expect(bad.ok).toBe(false);
    expect(bad.unverified).toEqual(["99 999"]);
  });
});

describe("retention", () => {
  it("aligns blocks by cumulative words and detects drops", () => {
    const spans = alignBlocks([{ id: "hook", words: 10 }, { id: "body", words: 30 }]);
    expect(spans[0]).toEqual({ blockId: "hook", start: 0, end: 0.25 });
    const curve = Array.from({ length: 100 }, (_, i) => 1 - i * 0.002);
    curve[50] = curve[49]! - 0.1;
    for (let i = 51; i < 100; i++) curve[i] = curve[i - 1]! - 0.002;
    const events = detectEvents(curve, spans);
    expect(events.some((e) => e.kind === "drop" && e.index === 50 && e.blockId === "body")).toBe(true);
    expect(initialRetention(curve, 600, "long")).toBeCloseTo(1 - (30 / 600) * 99 * 0.002, 3);
  });
});

describe("titles", () => {
  it("filters length and forbidden words", () => {
    expect(filterTitle("a".repeat(101), {})).toContain("100");
    expect(filterTitle("Le secret ultime", { forbidden: ["ultime"] })).toContain("interdit");
    expect(filterTitle("Bon titre", {})).toBeNull();
  });
  it("detects near duplicates", () => {
    expect([...nearDuplicates([[1, 0], [0.999, 0.01], [0, 1]])]).toEqual([1]);
  });
  it("kNN weights neighbours by similarity", () => {
    const r = knnPredict([1, 0], [
      { id: "a", channelId: "c", vector: [1, 0], score: Math.E },
      { id: "b", channelId: "c", vector: [0, 1], score: 100 },
    ]);
    expect(r?.logScore).toBeCloseTo(1);
  });
  it("ridge regression recovers a linear signal", () => {
    const X = Array.from({ length: 50 }, (_, i) => [i / 50, (i % 7) / 7, 1]);
    const y = X.map((x) => 2 * x[0]! - x[1]!);
    const model = fitRidge(X, y, 0.0001);
    expect(ridgePredict(model, [0.5, 0, 1])).toBeCloseTo(1 - 0 + (model.bias - model.bias), 1);
    expect(pairwiseAccuracy([
      { channelId: "c", actual: 1, predicted: 0.5 },
      { channelId: "c", actual: 2, predicted: 0.9 },
    ])).toBe(1);
  });
  it("selects diverse top titles", () => {
    const picked = selectDiverseTop([
      { index: 0, vector: [1, 0], structure: "question", score: 10 },
      { index: 1, vector: [1, 0.01], structure: "how_to", score: 9 },
      { index: 2, vector: [0, 1], structure: "question", score: 8 },
      { index: 3, vector: [0.5, 0.5], structure: "result", score: 7 },
    ]);
    expect(picked[0]).toBe(0);
    expect(picked).not.toContain(1); // too similar to 0
  });
});

describe("formats", () => {
  it("detects Shorts with the duration + vertical heuristic", () => {
    expect(detectYouTubeFormat({ durationS: 45, width: 1080, height: 1920, isLive: false })).toBe("short");
    expect(detectYouTubeFormat({ durationS: 170, width: 1920, height: 1080, isLive: false })).toBe("long");
    expect(detectYouTubeFormat({ durationS: 50, width: null, height: null, isLive: false })).toBe("short");
    expect(detectYouTubeFormat({ durationS: 50, width: null, height: null, isLive: true })).toBe("live");
  });
  it("parses ISO durations", () => {
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    expect(parseIsoDuration("PT45S")).toBe(45);
    expect(parseIsoDuration("P1DT1S")).toBe(86401);
  });
  it("watch time per impression = CTR × average duration", () => {
    expect(watchTimePerImpression(5, 120)).toBeCloseTo(6);
    expect(watchTimePerImpression(0.05, 120)).toBeCloseTo(6);
  });
});

describe("text diff", () => {
  it("finds inserted and deleted words", () => {
    const ops = diffWords("Bonjour à tous les amis", "Bonjour les amis");
    const stats = diffStats(ops);
    expect(stats.deleted).toBe(2);
    expect(stats.inserted).toBe(0);
    expect(compactDiff(ops)).toContain("[-à tous");
  });
});

describe("prompt templates", () => {
  it("renders required and optional variables", () => {
    expect(renderTemplate("Bonjour {{brand.name}} {{x?}}!", { brand: { name: "A" } })).toBe("Bonjour A !");
    expect(() => renderTemplate("{{missing}}", {})).toThrow();
    expect(renderTemplate("{{obj}}", { obj: { a: 1 } })).toContain('"a": 1');
  });
  it("parses prompt files", () => {
    const p = parsePromptFile("---\nkey: a.b\nversion: 2\ntier: haiku\neffort: low\nmax_tokens: 100\n---\n<system>\nS\n</system>\n<user>\nU\n</user>\n");
    expect(p).toMatchObject({ key: "a.b", version: 2, tier: "haiku", effort: "low", maxTokens: 100, system: "S", user: "U" });
  });
});

describe("jobs and quotas", () => {
  it("backoff grows and is capped", () => {
    expect(retryDelaySeconds(1)).toBe(60);
    expect(retryDelaySeconds(2)).toBe(240);
    expect(retryDelaySeconds(20)).toBe(6 * 3600);
  });
  it("YouTube quota day follows Pacific time", () => {
    // 2026-12-20 05:00 UTC is still 2026-12-19 in Los Angeles
    const t = new Date("2026-12-20T05:00:00Z");
    expect(quotaDay("youtube", t)).toBe("2026-12-19");
    expect(quotaDay("instagram", t)).toBe("2026-12-20");
    const reset = nextQuotaReset("youtube", t);
    expect(reset.toISOString().startsWith("2026-12-20T08:0")).toBe(true);
  });
});
