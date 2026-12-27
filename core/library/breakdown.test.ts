import { describe, expect, it } from "vitest";
import type { VideoBreakdown } from "@/prompts/schemas";
import { breakdownItems, timecode, transcriptText } from "./breakdown";

const full: VideoBreakdown = {
  language: "français",
  topic: "Le jeûne",
  angle: "Test sur soi",
  promise: "Savoir si ça marche",
  summary: "Résumé.",
  hook: { text: "J'ai arrêté de manger.", type: "contraste", why: "Surprend.", endSeconds: 6 },
  structure: [{ start: 0, role: "Accroche", content: "Annonce" }, { start: 75, role: "Corps", content: "Récit" }],
  callToAction: "",
  visual: { style: "Sobre", colors: ["noir", "ocre"], setting: "", framing: "Face caméra", onScreenText: "", graphics: "", editing: "Coupes franches", pace: "rapide", recurring: [] },
  scenes: [{ start: 3, description: "Assiette vide" }],
  sound: { voice: "Posée", music: "" },
  tags: ["Santé", "santé", " jeûne "],
  transcript: [{ start: 0, text: "J'ai arrêté de manger." }, { start: 6, text: " Voici la suite. " }],
};
const video = { title: "7 jours sans manger", channel: "Chaîne X", durationS: 600, format: "long" };

describe("timecode", () => {
  it("formats minutes and hours", () => {
    expect(timecode(5)).toBe("0:05");
    expect(timecode(75)).toBe("1:15");
    expect(timecode(3725)).toBe("1:02:05");
  });
});

describe("breakdownItems", () => {
  const items = breakdownItems(full, video);
  const get = (type: string) => items.find((i) => i.type === type)!;

  it("files one item of each kind", () => {
    expect(items.map((i) => i.type)).toEqual(["script", "hook", "topic", "format", "visual"]);
  });
  it("keeps only spoken words in the script, with duration and format for style measures", () => {
    expect(transcriptText(full)).toBe("J'ai arrêté de manger.\n\nVoici la suite.");
    expect(get("script").contentText).toBe(transcriptText(full));
    expect(get("script").metadata).toEqual({ format: "long", durationS: 600 });
  });
  it("cites the source, merges duplicate tags and omits empty fields", () => {
    expect(get("hook").notes).toContain("Chaîne X");
    expect(get("hook").tags).toEqual(["santé", "jeûne"]);
    expect(get("format").contentText).toBe("0:00 Accroche : Annonce\n1:15 Corps : Récit");
    expect(get("visual").contentText).toContain("Couleurs : noir, ocre");
    expect(get("visual").contentText).not.toContain("Musique");
  });
  it("skips script and hook for a video without speech or transcript", () => {
    const silent = breakdownItems({ ...full, transcript: [], hook: { ...full.hook, text: "" } }, video);
    expect(silent.map((i) => i.type)).toEqual(["topic", "format", "visual"]);
  });
});
