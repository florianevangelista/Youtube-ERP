import type { NavItem } from "./sidebar";

export type NavEntry = { path: string; label: string; icon: NavItem["icon"]; order: number };

/** Core screens of a brand (modules add theirs from the registry). */
export const CORE_NAV: NavEntry[] = [
  { path: "studio", label: "Studio", icon: "Kanban", order: 15 },
  { path: "identities", label: "Identités", icon: "Fingerprint", order: 80 },
  { path: "learning", label: "Apprentissage", icon: "FlaskConical", order: 85 },
  { path: "reports", label: "Bilans", icon: "FileBarChart", order: 90 },
  { path: "settings", label: "Réglages de la marque", icon: "Settings", order: 95 },
];

export function buildBrandNav(brandId: string, entries: NavEntry[]): NavItem[] {
  return [...entries, ...CORE_NAV]
    .sort((a, b) => a.order - b.order)
    .map((e) => ({ href: `/b/${brandId}/${e.path}`, label: e.label, icon: e.icon }));
}
