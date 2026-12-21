/**
 * Verification of the numbers cited in an AI report: every number in the
 * text must exist in the aggregated data given to the prompt (allowing for
 * rounding, percentages and thousands/millions shorthands).
 */
export type CitedNumber = { raw: string; value: number; isPercent: boolean };

export function parseFrenchNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function extractNumbers(text: string): CitedNumber[] {
  const out: CitedNumber[] = [];
  const re = /(?<![\p{L}\d.,])(\d{1,3}(?:[\s\u00a0\u202f]\d{3})+|\d+)(?:[.,](\d+))?\s*(%|k|K|M|×|x)?(?![\p{L}\d])/gu;
  for (const m of text.matchAll(re)) {
    const intPart = m[1]!;
    const dec = m[2];
    const suffix = m[3];
    let value = parseFrenchNumber(dec ? `${intPart}.${dec}` : intPart);
    if (value == null) continue;
    if (suffix === "k" || suffix === "K") value *= 1_000;
    if (suffix === "M") value *= 1_000_000;
    out.push({ raw: m[0].trim(), value, isPercent: suffix === "%" });
  }
  return out;
}

export function collectDataNumbers(data: unknown, out: number[] = []): number[] {
  if (typeof data === "number" && Number.isFinite(data)) out.push(data);
  else if (typeof data === "string") {
    for (const n of extractNumbers(data)) out.push(n.value);
  } else if (Array.isArray(data)) {
    for (const d of data) collectDataNumbers(d, out);
    out.push(data.length);
  } else if (data && typeof data === "object") {
    for (const v of Object.values(data)) collectDataNumbers(v, out);
  }
  return out;
}

function matches(cited: CitedNumber, known: number): boolean {
  const candidates = [known];
  if (Math.abs(known) <= 1.5) candidates.push(known * 100); // ratio quoted as a percentage
  if (cited.isPercent && Math.abs(known) > 1.5) candidates.push(known);
  return candidates.some((k) => {
    const tolerance = Math.max(Math.abs(k) * 0.006, 0.051);
    if (Math.abs(cited.value - k) <= tolerance) return true;
    // shorthands such as "12k" or "1,2 M"
    if (Math.abs(k) >= 1000 && Math.abs(cited.value - k) <= Math.abs(k) * 0.05 && /[kKM]/.test(cited.raw)) return true;
    // rounding to an integer
    return Math.round(k) === cited.value;
  });
}

export type NumberVerification = { ok: boolean; unverified: string[]; checked: number };

/**
 * Small integers used as counts in prose (1 to 3) and the allowed numbers
 * (dates, settings...) are accepted.
 */
export function verifyNumbers(text: string, data: unknown, allowed: number[] = []): NumberVerification {
  const known = [...collectDataNumbers(data), ...allowed];
  const cited = extractNumbers(text);
  const unverified: string[] = [];
  for (const c of cited) {
    if (!c.isPercent && Number.isInteger(c.value) && c.value >= 0 && c.value <= 3) continue;
    if (!known.some((k) => matches(c, k))) unverified.push(c.raw);
  }
  return { ok: unverified.length === 0, unverified: [...new Set(unverified)], checked: cited.length };
}
