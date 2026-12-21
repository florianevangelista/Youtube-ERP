import type { ModuleManifest } from "./types";
import dashboard from "@/modules/dashboard/manifest";
import watch from "@/modules/watch/manifest";
import scripts from "@/modules/scripts/manifest";
import titles from "@/modules/titles/manifest";
import thumbnails from "@/modules/thumbnails/manifest";
import visuals from "@/modules/visuals/manifest";
import library from "@/modules/library/manifest";

/**
 * Module registry. Adding a tool = adding a folder in /modules with a
 * manifest.ts and listing it here. Menu, routes, content tabs and jobs are
 * all built from this list.
 */
const MODULES: ModuleManifest[] = [dashboard, watch, scripts, titles, thumbnails, visuals, library];

export function listModules(): ModuleManifest[] {
  return MODULES.filter((m) => m.enabled);
}

export function getModule(id: string): ModuleManifest | undefined {
  return listModules().find((m) => m.id === id);
}

export function menuEntries() {
  return listModules()
    .filter((m) => m.menu)
    .map((m) => ({ id: m.id, label: m.menu!.label, icon: m.menu!.icon, order: m.menu!.order }))
    .sort((a, b) => a.order - b.order);
}

export function contentTabs() {
  return listModules()
    .flatMap((m) => (m.contentTabs ?? []).map((t) => ({ ...t, moduleId: m.id })))
    .sort((a, b) => a.order - b.order);
}

export function scheduledJobTypes(period: "daily" | "weekly" | "monthly"): string[] {
  return listModules().flatMap((m) => m.schedules?.[period] ?? []);
}
