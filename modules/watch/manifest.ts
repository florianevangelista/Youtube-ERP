import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "watch",
  name: "Veille",
  description: "Comptes suivis, surperformances de la niche, sujets porteurs et opportunités.",
  menu: { label: "Veille", icon: "Radar", order: 20, group: "inspire", mobile: "Veille" },
  contextNeeds: ["brand", "writingIdentity", "rules", "platformKnowledge"],
  prompts: ["topics.label", "topics.angle"],
  enabled: true,
  screens: () => import("./screens"),
};

export default manifest;
