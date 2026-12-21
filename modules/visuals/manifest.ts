import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "visuals",
  name: "Visuels vidéo",
  description: "Découpage visuel du script : un type de plan par séquence, contrôles par le code, export CSV et PDF.",
  contextNeeds: ["brand", "visualIdentity", "formatTemplates", "rules", "writingIdentity"],
  prompts: ["visuals.plan"],
  enabled: true,
  screens: () => import("./screens"),
  contentTabs: [{ id: "visuals", label: "Visuels", order: 40, load: () => import("./visuals-tab") }],
};

export default manifest;
