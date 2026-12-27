import type { VideoBreakdown } from "@/prompts/schemas";
import type { LibraryType } from "./types";

/** Files a video breakdown into library items. Pure functions. */
export type BreakdownVideo = { title: string; channel: string; durationS: number | null; format: string };

export type ItemDraft = {
  type: LibraryType;
  title: string;
  contentText: string;
  notes: string;
  tags: string[];
  metadata: Record<string, unknown>;
};

export function timecode(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Spoken text only, one paragraph per segment: it feeds style measures and search. */
export function transcriptText(b: VideoBreakdown): string {
  return b.transcript.map((t) => t.text.trim()).filter(Boolean).join("\n\n");
}

function lines(parts: [string, string | string[]][]): string {
  return parts
    .map(([label, v]) => [label, (Array.isArray(v) ? v.join(", ") : v).trim()] as const)
    .filter(([, v]) => v)
    .map(([label, v]) => `${label} : ${v}`)
    .join("\n");
}

function short(text: string, max = 90): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/** One item per kind of reference; a kind with nothing to file is skipped. */
export function breakdownItems(b: VideoBreakdown, video: BreakdownVideo): ItemDraft[] {
  const source = `Vidéo « ${video.title} » (${video.channel})`;
  const format = video.format === "short" || video.format === "long" ? { format: video.format } : {};
  const base = { tags: [...new Set(b.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 6) };
  const drafts: ItemDraft[] = [];
  const add = (type: LibraryType, title: string, contentText: string, notes = "", metadata: Record<string, unknown> = {}) => {
    if (contentText.trim()) drafts.push({ type, title: short(title), contentText: contentText.trim(), notes: [notes, source].filter(Boolean).join("\n"), metadata, ...base });
  };

  add("script", video.title, transcriptText(b), "", { ...format, ...(video.durationS ? { durationS: video.durationS } : {}) });
  add("hook", b.hook.text, b.hook.text, lines([["Type", b.hook.type], ["Pourquoi elle fonctionne", b.hook.why]]), format);
  add("topic", b.topic, lines([["Sujet", b.topic], ["Angle", b.angle], ["Promesse", b.promise], ["Résumé", b.summary]]));
  add(
    "format",
    `Structure : ${video.title}`,
    [...b.structure.map((p) => `${timecode(p.start)} ${p.role} : ${p.content}`), lines([["Appel à l'action", b.callToAction]])].filter(Boolean).join("\n"),
  );
  add(
    "visual",
    `Style visuel : ${video.title}`,
    [
      lines([
        ["Style", b.visual.style],
        ["Couleurs", b.visual.colors],
        ["Décor et lumière", b.visual.setting],
        ["Cadrages", b.visual.framing],
        ["Textes à l'écran", b.visual.onScreenText],
        ["Illustrations", b.visual.graphics],
        ["Montage", b.visual.editing],
        ["Rythme", b.visual.pace],
        ["Éléments récurrents", b.visual.recurring],
        ["Voix", b.sound.voice],
        ["Musique et sons", b.sound.music],
      ]),
      b.scenes.map((s) => `${timecode(s.start)} ${s.description}`).join("\n"),
    ].filter(Boolean).join("\n\n"),
  );
  return drafts;
}
