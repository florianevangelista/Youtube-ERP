import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireBrandAccess } from "@/core/auth/session";
import { getModule } from "@/core/modules/registry";

export const maxDuration = 300;

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const manifest = getModule((await params).module);
  return manifest ? { title: manifest.menu?.label ?? manifest.name } : {};
}

/** Module router: /b/<brand>/m/<module>/<screen>/... → manifest screens. */
export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string; module: string; path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { brandId, module, path = [] } = await params;
  await requireBrandAccess(brandId);
  const manifest = getModule(module);
  if (!manifest?.screens) notFound();
  const screens = (await manifest.screens()).default;
  const screen = screens[path[0] ?? ""] ?? screens["*"];
  if (!screen) notFound();
  return screen({ brandId, path, searchParams: await searchParams });
}
