import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "scripts",
  name: "Scripts",
  description: "Préparation, écriture, critique et réécriture selon la formule en 7 blocs, dans la voix de la marque.",
  contextNeeds: ["brand", "writingIdentity", "formatTemplates", "rules", "winners", "platformKnowledge"],
  prompts: ["script.prepare", "script.write", "script.block", "script.critique", "script.rewrite", "script.transform", "script.editdiff"],
  enabled: true,
  screens: () => import("./screens"),
  contentTabs: [{ id: "script", label: "Script", order: 10, load: () => import("./script-tab") }],
  jobs: () => import("./jobs"),
};

export default manifest;
