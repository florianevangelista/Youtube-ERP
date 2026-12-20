import "server-only";
import type { JobHandler } from "./types";
import { listModules } from "@/core/modules/registry";

type HandlerMap = Record<string, JobHandler>;

/** Job handlers of the core and of the platform connectors, loaded lazily. */
const SOURCES: (() => Promise<{ default: HandlerMap }>)[] = [
  () => import("./core-handlers"),
  () => import("@/core/engine/jobs"),
  () => import("@/core/library/jobs"),
  () => import("@/core/learning/jobs"),
  () => import("@/core/contents/jobs"),
  () => import("@/platforms/youtube/jobs"),
  () => import("@/platforms/instagram/jobs"),
  () => import("@/platforms/tiktok/jobs"),
];

let cache: HandlerMap | null = null;

async function loadAll(): Promise<HandlerMap> {
  if (cache) return cache;
  const maps = await Promise.all(SOURCES.map((load) => load().then((m) => m.default)));
  const moduleMaps = await Promise.all(
    listModules()
      .filter((m) => m.jobs)
      .map((m) => m.jobs!().then((mod) => mod.default)),
  );
  cache = Object.assign({}, ...maps, ...moduleMaps) as HandlerMap;
  return cache;
}

export async function resolveJobHandler(type: string): Promise<JobHandler | undefined> {
  const all = await loadAll();
  return all[type];
}

export async function listJobTypes(): Promise<string[]> {
  return Object.keys(await loadAll()).sort();
}
