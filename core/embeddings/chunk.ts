/**
 * Splits a library item into passages before vectorization.
 * - short types (hook, title, topic): one passage
 * - scripts and long texts: one passage per section or paragraph; tiny
 *   paragraphs are merged, very long ones are split on sentence boundaries.
 */
export type ChunkableType = "script" | "hook" | "title" | "thumbnail" | "visual" | "topic" | "format" | "other";

const SINGLE_PASSAGE: ChunkableType[] = ["hook", "title", "topic", "thumbnail", "visual"];

export function countWords(text: string): number {
  const m = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}«"0-9[])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function chunkText(
  text: string,
  type: ChunkableType,
  options: { minWords?: number; maxWords?: number } = {},
): string[] {
  const minWords = options.minWords ?? 40;
  const maxWords = options.maxWords ?? 220;
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (SINGLE_PASSAGE.includes(type)) return [normalized];

  // Sections: markdown headings or blank lines.
  const rawParts = normalized
    .split(/\n(?=#{1,6}\s)|\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Split oversized parts on sentences.
  const parts: string[] = [];
  for (const part of rawParts) {
    if (countWords(part) <= maxWords) {
      parts.push(part);
      continue;
    }
    let current: string[] = [];
    let words = 0;
    for (const sentence of splitSentences(part)) {
      const w = countWords(sentence);
      if (words + w > maxWords && current.length > 0) {
        parts.push(current.join(" "));
        current = [];
        words = 0;
      }
      current.push(sentence);
      words += w;
    }
    if (current.length) parts.push(current.join(" "));
  }

  // Merge small consecutive parts.
  const merged: string[] = [];
  for (const part of parts) {
    const last = merged[merged.length - 1];
    if (last !== undefined && countWords(last) < minWords && countWords(last) + countWords(part) <= maxWords) {
      merged[merged.length - 1] = `${last}\n\n${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged;
}
