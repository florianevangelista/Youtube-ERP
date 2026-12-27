export const LIBRARY_TYPES = ["script", "hook", "title", "thumbnail", "visual", "topic", "format", "other"] as const;
export type LibraryType = (typeof LIBRARY_TYPES)[number];

export const LIBRARY_TYPE_LABELS: Record<LibraryType, string> = {
  script: "Script",
  hook: "Accroche",
  title: "Titre",
  thumbnail: "Miniature",
  visual: "Visuel",
  topic: "Sujet",
  format: "Format",
  other: "Autre",
};
