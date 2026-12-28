import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "library",
  name: "Bibliothèque",
  description: "Références de la marque : scripts, accroches, titres, miniatures, visuels, avec recherche hybride.",
  menu: { label: "Bibliothèque", icon: "Library", order: 70, group: "inspire", mobile: "Biblio" },
  contextNeeds: ["brand"],
  prompts: ["library.describe", "library.breakdown"],
  enabled: true,
  screens: () => import("./screens"),
};

export default manifest;
