/**
 * Code checks of a thumbnail concept: text length, repetition of the title,
 * palette consistency with the visual identity.
 */
export type ThumbnailCheck = { code: string; ok: boolean; message: string };

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function colorDistance(a: string, b: string): number | null {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  if (!x || !y) return null;
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2);
}

const STOP = new Set(["le", "la", "les", "un", "une", "des", "de", "du", "et", "à", "a", "en", "pour", "sur", "the", "of", "to", "in", "ce", "ces", "mon", "ma", "mes", "ton", "ta", "tes", "votre", "vos", "est", "sont"]);

export function significantWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Share of the thumbnail's significant words that already appear in the title. */
export function titleOverlap(thumbnailText: string, title: string): number {
  const words = significantWords(thumbnailText);
  if (words.length === 0) return 0;
  const titleWords = new Set(significantWords(title));
  return words.filter((w) => titleWords.has(w)).length / words.length;
}

export function checkThumbnailConcept(params: {
  text: string;
  title: string | null;
  colors: string[];
  palette: string[];
  maxWords?: number;
}): ThumbnailCheck[] {
  const checks: ThumbnailCheck[] = [];
  const words = params.text.trim() ? params.text.trim().split(/\s+/).length : 0;
  const maxWords = params.maxWords ?? 5;
  checks.push({ code: "text_length", ok: words <= maxWords, message: words <= maxWords ? `${words} mot(s) de texte` : `${words} mots : au-delà de ${maxWords}, la miniature se lit mal en petit` });
  if (params.title && words > 0) {
    const overlap = titleOverlap(params.text, params.title);
    checks.push({ code: "title_relation", ok: overlap < 0.5, message: overlap < 0.5 ? "Le texte complète le titre" : "Le texte répète le titre : il doit le compléter" });
  }
  if (params.palette.length > 0 && params.colors.length > 0) {
    const off = params.colors.filter((c) => {
      const d = params.palette.map((p) => colorDistance(c, p)).filter((x): x is number => x != null);
      return d.length > 0 && Math.min(...d) > 120;
    });
    checks.push({ code: "palette", ok: off.length === 0, message: off.length === 0 ? "Couleurs cohérentes avec la palette" : `Couleurs hors palette : ${off.join(", ")}` });
  }
  return checks;
}
