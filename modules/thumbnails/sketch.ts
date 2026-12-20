import type { ThumbnailConcept } from "@/prompts/schemas";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function safeColor(c: string, fallback: string): string {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim()) ? c.trim() : fallback;
}

const clamp = (x: number) => Math.max(0, Math.min(100, Number.isFinite(x) ? x : 0));

/**
 * Simple layout sketch (shapes and text) from the concept's layout, in
 * 0-100 coordinates on a 16:9 frame (9:16 when vertical).
 */
export function conceptSketchSvg(concept: Pick<ThumbnailConcept, "layout" | "text">, vertical = false): string {
  const W = vertical ? 360 : 640;
  const H = vertical ? 640 : 360;
  const sx = (v: number) => (clamp(v) / 100) * W;
  const sy = (v: number) => (clamp(v) / 100) * H;
  const parts: string[] = [`<rect x="0" y="0" width="${W}" height="${H}" fill="#e5e7eb"/>`];
  const order = { background: 0, shape: 1, object: 2, face: 3, text: 4 } as const;
  const items = [...concept.layout].sort((a, b) => order[a.type] - order[b.type]);
  for (const el of items) {
    const x = sx(el.x);
    const y = sy(el.y);
    const w = Math.max(4, sx(el.w));
    const h = Math.max(4, sy(el.h));
    const color = safeColor(el.color, el.type === "text" ? "#111827" : "#9ca3af");
    switch (el.type) {
      case "background":
        parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`);
        break;
      case "face":
        parts.push(
          `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${color}" stroke="#111827" stroke-width="2"/>`,
          `<text x="${x + w / 2}" y="${y + h / 2}" font-size="12" text-anchor="middle" dominant-baseline="middle" fill="#111827">${esc(el.label || "visage")}</text>`,
        );
        break;
      case "text": {
        const size = Math.max(12, Math.min(h * 0.7, (w / Math.max(1, (el.label || concept.text).length)) * 1.8));
        parts.push(
          `<text x="${x + w / 2}" y="${y + h / 2}" font-size="${size.toFixed(0)}" font-weight="800" font-family="Arial, sans-serif" text-anchor="middle" dominant-baseline="middle" fill="${color}" stroke="#000" stroke-width="1">${esc(el.label || concept.text)}</text>`,
        );
        break;
      }
      default:
        parts.push(
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${color}" fill-opacity="0.85" stroke="#111827" stroke-dasharray="4 3"/>`,
          `<text x="${x + w / 2}" y="${y + h / 2}" font-size="11" text-anchor="middle" dominant-baseline="middle" fill="#111827">${esc(el.label)}</text>`,
        );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join("")}</svg>`;
}
