import type { ModuleManifest } from "@/core/modules/types";

const manifest: ModuleManifest = {
  id: "thumbnails",
  name: "Miniatures",
  description: "Traits gagnants de la niche, galerie des miniatures à 5× ou plus et 3 concepts de miniature avec croquis.",
  menu: { label: "Miniatures", icon: "Image", order: 40, group: "create" },
  contextNeeds: ["brand", "visualIdentity", "rules", "nicheTraits", "winners"],
  prompts: ["thumbnails.concepts"],
  enabled: true,
  screens: () => import("./screens"),
  contentTabs: [{ id: "thumbnails", label: "Miniatures", order: 30, load: () => import("./thumbnails-tab") }],
};

export default manifest;
