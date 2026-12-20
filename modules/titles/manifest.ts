import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "titles",
  name: "Titres",
  description: "25 titres, filtres, vérification de la promesse, classement (Claude, plus proches voisins ou régression), 3 variantes diverses.",
  contextNeeds: ["brand", "writingIdentity", "rules", "winners"],
  prompts: ["titles.generate", "titles.promise", "titles.rank", "hooks.variants"],
  enabled: true,
  contentTabs: [{ id: "titles", label: "Titres", order: 20, load: () => import("./titles-tab") }],
};

export default manifest;
