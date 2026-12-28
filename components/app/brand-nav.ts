import type { MenuGroup } from "@/core/modules/types";
import type { NavItem } from "./sidebar";

export type NavEntry = { path: string; label: string; icon: NavItem["icon"]; order: number; group?: MenuGroup; mobile?: string };

/** Core screens of a brand (modules add theirs from the registry). */
export const CORE_NAV: NavEntry[] = [
  { path: "studio", label: "Studio", icon: "Kanban", order: 15, group: "create", mobile: "Studio" },
  { path: "identities", label: "Identités", icon: "Fingerprint", order: 80, group: "learn" },
  { path: "learning", label: "Apprentissage", icon: "FlaskConical", order: 85, group: "learn" },
  { path: "reports", label: "Bilans", icon: "FileBarChart", order: 90, group: "learn" },
  { path: "settings", label: "Réglages de la marque", icon: "Settings", order: 95, group: "settings" },
];

const GROUPS: { id: MenuGroup | undefined; label: string | null }[] = [
  { id: undefined, label: null },
  { id: "create", label: "Créer" },
  { id: "inspire", label: "S'inspirer" },
  { id: "learn", label: "Apprendre" },
  { id: "settings", label: "Réglages" },
];

export type NavGroup = { label: string | null; items: NavItem[] };

export function buildBrandNav(brandId: string, entries: NavEntry[]): NavGroup[] {
  const sorted = [...entries, ...CORE_NAV].sort((a, b) => a.order - b.order);
  return GROUPS.map((g) => ({
    label: g.label,
    items: sorted.filter((e) => e.group === g.id).map((e) => ({ href: `/b/${brandId}/${e.path}`, label: e.label, icon: e.icon, mobile: e.mobile })),
  })).filter((g) => g.items.length > 0);
}
