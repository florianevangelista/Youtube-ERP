import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "dashboard",
  name: "Tableau de bord",
  description: "Performance des comptes, vidéos de la marque et alertes ; analyse après publication.",
  menu: { label: "Tableau de bord", icon: "LayoutDashboard", order: 10, mobile: "Tableau" },
  contextNeeds: ["brand", "accounts"],
  prompts: [],
  enabled: true,
  screens: () => import("./screens"),
  contentTabs: [{ id: "analysis", label: "Analyse", order: 60, load: () => import("./analysis-tab") }],
};

export default manifest;
