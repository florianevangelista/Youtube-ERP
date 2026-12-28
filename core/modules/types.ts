import type { ReactNode } from "react";
import type { JobHandler } from "@/core/jobs/types";
import type { BrandContextNeed } from "@/core/brand-context/types";

/** Sections of the brand menu; entries without a group come first. */
export type MenuGroup = "create" | "inspire" | "learn" | "settings";

/** Icons available to module menu entries (lucide-react names). */
export type ModuleIcon =
  | "LayoutDashboard"
  | "Radar"
  | "FileText"
  | "Type"
  | "Image"
  | "Clapperboard"
  | "Library"
  | "FileBarChart";

export type ModuleScreenProps = {
  brandId: string;
  /** Path segments after /b/<brandId>/<moduleId>/ */
  path: string[];
  searchParams: Record<string, string | string[] | undefined>;
};

export type ModuleScreen = (props: ModuleScreenProps) => Promise<ReactNode> | ReactNode;

export type ContentTabProps = { brandId: string; contentId: string };

export type ModuleManifest = {
  id: string;
  name: string;
  description: string;
  /** Menu entry (mobile: short label, for the phone tab bar); omit for modules that only contribute content tabs. */
  menu?: { label: string; icon: ModuleIcon; order: number; group?: MenuGroup; mobile?: string };
  /** Data from the brand brain the module reads through getBrandContext(). */
  contextNeeds: BrandContextNeed[];
  /** Prompt keys the module runs (files in /prompts). */
  prompts: string[];
  /** Feature flag; when false the module disappears from the menu, routes and jobs. */
  enabled: boolean;
  /** Screens of the module, by first path segment ("" = index). Loaded lazily. */
  screens?: () => Promise<{ default: Record<string, ModuleScreen> }>;
  /** Tabs the module adds to the content page (Fiche Contenu). */
  contentTabs?: { id: string; label: string; order: number; load: () => Promise<{ default: (p: ContentTabProps) => Promise<ReactNode> | ReactNode }> }[];
  /** Background job handlers the module registers, by job type. Loaded lazily. */
  jobs?: () => Promise<{ default: Record<string, JobHandler> }>;
  /** Job types queued by the weekly / daily / monthly schedulers, per brand. */
  schedules?: { daily?: string[]; weekly?: string[]; monthly?: string[] };
};
