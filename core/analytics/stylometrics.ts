import { countWords, splitSentences } from "@/core/embeddings/chunk";
import { mean, median, quantile } from "./stats";

/**
 * Writing measures computed by code (not by Claude) from reference texts:
 * sentence length, share of questions/exclamations, tu/vous, frequent words,
 * recurring expressions, script length by format, words per minute.
 */
export const FRENCH_STOPWORDS = new Set(
  (
    "a ai aie ait as au aux avec avoir c ça ca ce ceci cela celle celles celui ces cet cette chez comme d dans de des du elle elles en es est et etc été être eu eux il ils j je l la le les leur leurs lui m ma mais me même mes moi mon n ne ni nos notre nous on ont ou où par pas plus pour qu que quel quelle qui s sa sans se ses si son sont sur t ta te tes toi ton tous tout toute toutes tu un une vos votre vous y à é très bien aussi alors donc car fait faire peut peu tout encore là ici ont était vraiment juste quand comment parce cest c'est j'ai qu'il qu'on n'est d'un d'une l'on"
  ).split(/\s+/),
);

export type ReferenceText = { text: string; format?: "short" | "long" | null; durationS?: number | null };

export type Stylometrics = {
  textCount: number;
  wordCount: number;
  sentenceLength: { mean: number | null; median: number | null; p90: number | null; distribution: Record<string, number> };
  questionShare: number;
  exclamationShare: number;
  address: { tu: number; vous: number; dominant: "tu" | "vous" | "mixte" | "aucun" };
  frequentWords: { word: string; count: number }[];
  recurringExpressions: { expression: string; count: number; texts: number }[];
  scriptLength: { short: number | null; long: number | null; all: number | null };
  wordsPerMinute: number | null;
};

const BUCKETS: [string, number, number][] = [
  ["1-5", 1, 5],
  ["6-10", 6, 10],
  ["11-15", 11, 15],
  ["16-20", 16, 20],
  ["21-30", 21, 30],
  ["31+", 31, Number.POSITIVE_INFINITY],
];

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) ?? []).map((w) => w.replace(/’/g, "'"));
}

export function countAddress(text: string): { tu: number; vous: number } {
  const words = tokenize(text);
  let tu = 0;
  let vous = 0;
  for (const w of words) {
    if (["tu", "toi", "ton", "ta", "tes", "t'as", "t'es", "te"].includes(w) || /^t'/.test(w)) tu++;
    if (["vous", "votre", "vos"].includes(w)) vous++;
  }
  return { tu, vous };
}

export function dominantAddress(tu: number, vous: number): "tu" | "vous" | "mixte" | "aucun" {
  if (tu === 0 && vous === 0) return "aucun";
  if (tu >= 3 * Math.max(1, vous)) return "tu";
  if (vous >= 3 * Math.max(1, tu)) return "vous";
  return "mixte";
}

export function computeStylometrics(refs: ReferenceText[]): Stylometrics {
  const sentenceLengths: number[] = [];
  let questions = 0;
  let exclamations = 0;
  let sentences = 0;
  let tu = 0;
  let vous = 0;
  let totalWords = 0;
  const wordCounts = new Map<string, number>();
  const ngramCounts = new Map<string, { count: number; texts: Set<number> }>();
  const lengthsShort: number[] = [];
  const lengthsLong: number[] = [];
  const lengthsAll: number[] = [];
  const wpms: number[] = [];

  refs.forEach((ref, idx) => {
    const text = ref.text.trim();
    if (!text) return;
    const words = countWords(text);
    totalWords += words;
    lengthsAll.push(words);
    if (ref.format === "short") lengthsShort.push(words);
    if (ref.format === "long") lengthsLong.push(words);
    if (ref.durationS && ref.durationS > 0) wpms.push(words / (ref.durationS / 60));

    for (const s of splitSentences(text)) {
      const n = countWords(s);
      if (n === 0) continue;
      sentences++;
      sentenceLengths.push(n);
      if (/\?\s*$/.test(s)) questions++;
      if (/!\s*$/.test(s)) exclamations++;
    }
    const addr = countAddress(text);
    tu += addr.tu;
    vous += addr.vous;

    const tokens = tokenize(text);
    for (const t of tokens) {
      if (t.length < 3 || FRENCH_STOPWORDS.has(t)) continue;
      wordCounts.set(t, (wordCounts.get(t) ?? 0) + 1);
    }
    for (let n = 2; n <= 4; n++) {
      for (let i = 0; i + n <= tokens.length; i++) {
        const gram = tokens.slice(i, i + n);
        if (FRENCH_STOPWORDS.has(gram[0]!) && FRENCH_STOPWORDS.has(gram[n - 1]!)) continue;
        const key = gram.join(" ");
        const entry = ngramCounts.get(key) ?? { count: 0, texts: new Set<number>() };
        entry.count++;
        entry.texts.add(idx);
        ngramCounts.set(key, entry);
      }
    }
  });

  const distribution: Record<string, number> = {};
  for (const [label, lo, hi] of BUCKETS) {
    const c = sentenceLengths.filter((l) => l >= lo && l <= hi).length;
    distribution[label] = sentences > 0 ? c / sentences : 0;
  }

  const recurring = [...ngramCounts.entries()]
    .filter(([, v]) => v.count >= 3 && v.texts.size >= Math.min(2, refs.length))
    .sort((a, b) => b[1].count * b[0].split(" ").length - a[1].count * a[0].split(" ").length)
    .slice(0, 25)
    .map(([expression, v]) => ({ expression, count: v.count, texts: v.texts.size }));

  return {
    textCount: refs.filter((r) => r.text.trim()).length,
    wordCount: totalWords,
    sentenceLength: {
      mean: mean(sentenceLengths),
      median: median(sentenceLengths),
      p90: quantile(sentenceLengths, 0.9),
      distribution,
    },
    questionShare: sentences ? questions / sentences : 0,
    exclamationShare: sentences ? exclamations / sentences : 0,
    address: { tu, vous, dominant: dominantAddress(tu, vous) },
    frequentWords: [...wordCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([word, count]) => ({ word, count })),
    recurringExpressions: recurring,
    scriptLength: { short: median(lengthsShort), long: median(lengthsLong), all: median(lengthsAll) },
    wordsPerMinute: median(wpms),
  };
}
