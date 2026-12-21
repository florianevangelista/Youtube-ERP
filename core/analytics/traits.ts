/**
 * Turns a video feature sheet (video.features) into boolean traits used by
 * the intra-channel comparison. Each trait has a stable key, a scope and a
 * French label for rules.
 */
export type TraitScope = "topic" | "title" | "thumbnail" | "hook";

export type FeatureSheet = {
  editorialFormat?: string;
  emotion?: string;
  title?: { structure?: string; length?: number; hasNumber?: boolean; curiosityLoop?: boolean; contrast?: boolean };
  thumbnail?: {
    faces?: number;
    faceSize?: string;
    emotion?: string;
    eyeContact?: boolean;
    text?: { present?: boolean; words?: number };
    contrast?: string;
    subjects?: number;
    background?: string;
    titleRelation?: string;
  };
  hook?: { type?: string | null };
};

export function traitsFromFeatures(f: FeatureSheet): Record<string, boolean> {
  const t: Record<string, boolean> = {};
  if (f.editorialFormat) t[`topic.format=${f.editorialFormat}`] = true;
  const title = f.title;
  if (title) {
    if (title.structure) t[`title.structure=${title.structure}`] = true;
    if (title.hasNumber !== undefined) t["title.has_number"] = Boolean(title.hasNumber);
    if (title.curiosityLoop !== undefined) t["title.curiosity_loop"] = Boolean(title.curiosityLoop);
    if (title.contrast !== undefined) t["title.contrast"] = Boolean(title.contrast);
    if (typeof title.length === "number") {
      t["title.short<=50"] = title.length <= 50;
      t["title.long>70"] = title.length > 70;
    }
  }
  const th = f.thumbnail;
  if (th) {
    if (typeof th.faces === "number") {
      t["thumbnail.face"] = th.faces > 0;
      t["thumbnail.multiple_faces"] = th.faces > 1;
    }
    if (th.faceSize) t["thumbnail.face_large"] = th.faceSize === "large";
    if (th.eyeContact !== undefined) t["thumbnail.eye_contact"] = Boolean(th.eyeContact);
    if (th.text) {
      const present = Boolean(th.text.present);
      t["thumbnail.text"] = present;
      if (present && typeof th.text.words === "number") {
        t["thumbnail.text<=3_words"] = th.text.words <= 3;
        t["thumbnail.text>5_words"] = th.text.words > 5;
      }
    }
    if (th.contrast) t["thumbnail.high_contrast"] = th.contrast === "high";
    if (th.background) t["thumbnail.simple_background"] = th.background === "simple";
    if (typeof th.subjects === "number") t["thumbnail.single_subject"] = th.subjects <= 1;
    if (th.titleRelation) t["thumbnail.complements_title"] = th.titleRelation === "complements";
  }
  if (f.hook?.type) t[`hook.type=${f.hook.type}`] = true;
  return t;
}

export function traitScope(key: string): TraitScope {
  const prefix = key.split(".")[0];
  if (prefix === "title" || prefix === "thumbnail" || prefix === "hook") return prefix;
  return "topic";
}

const STRUCTURE_LABELS: Record<string, string> = {
  question: "en question",
  numbered_list: "en liste chiffrée",
  how_to: "en « comment »",
  strong_statement: "en affirmation forte",
  contrast: "en contraste A contre B",
  challenge: "en défi",
  result: "centré sur un résultat",
  other: "de structure atypique",
};

const FORMAT_LABELS: Record<string, string> = {
  tutorial: "tutoriel",
  list: "liste",
  story: "histoire",
  reaction: "réaction",
  test: "test",
  comparison: "comparaison",
  news: "actualité",
  other: "autre format",
};

export function traitLabel(key: string): string {
  const [name, value] = key.split("=");
  switch (name) {
    case "topic.format":
      return `Format éditorial : ${FORMAT_LABELS[value ?? ""] ?? value}`;
    case "title.structure":
      return `Titre ${STRUCTURE_LABELS[value ?? ""] ?? value}`;
    case "hook.type":
      return `Accroche de type « ${value} »`;
  }
  const labels: Record<string, string> = {
    "title.has_number": "Titre avec un chiffre",
    "title.curiosity_loop": "Titre avec une boucle de curiosité",
    "title.contrast": "Titre avec un contraste",
    "title.short<=50": "Titre court (50 caractères ou moins)",
    "title.long>70": "Titre long (plus de 70 caractères)",
    "thumbnail.face": "Miniature avec un visage",
    "thumbnail.multiple_faces": "Miniature avec plusieurs visages",
    "thumbnail.face_large": "Miniature avec un grand visage",
    "thumbnail.eye_contact": "Miniature avec regard caméra",
    "thumbnail.text": "Miniature avec du texte",
    "thumbnail.text<=3_words": "Miniature avec 3 mots ou moins",
    "thumbnail.text>5_words": "Miniature avec plus de 5 mots",
    "thumbnail.high_contrast": "Miniature très contrastée",
    "thumbnail.simple_background": "Miniature à fond simple",
    "thumbnail.single_subject": "Miniature à sujet unique",
    "thumbnail.complements_title": "Texte de miniature qui complète le titre",
  };
  return labels[key] ?? key;
}
