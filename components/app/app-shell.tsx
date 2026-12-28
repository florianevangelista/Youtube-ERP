"use client";

import { useParams } from "next/navigation";
import { MobileHeader, MobileTabBar, Sidebar } from "./sidebar";
import { buildBrandNav, type NavEntry } from "./brand-nav";
import { UnsavedGuardProvider } from "./unsaved-guard";

/** Client shell: reads the current brand from the URL to build the menu. */
export function AppShell({
  brands,
  moduleNav,
  isAdmin,
  email,
  children,
}: {
  brands: { id: string; name: string }[];
  moduleNav: NavEntry[];
  isAdmin: boolean;
  email: string | null;
  children: React.ReactNode;
}) {
  const params = useParams<{ brandId?: string }>();
  const brandId = params.brandId && brands.some((b) => b.id === params.brandId) ? params.brandId : null;
  const nav = { brands, currentBrandId: brandId, groups: brandId ? buildBrandNav(brandId, moduleNav) : [], isAdmin, email };
  return (
    <UnsavedGuardProvider>
      <a href="#main" className="sr-only z-50 rounded-md bg-background p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Aller au contenu</a>
      <div className="flex h-dvh flex-col md:flex-row print:block print:h-auto">
        <Sidebar {...nav} />
        <MobileHeader {...nav} />
        <main id="main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto outline-none print:overflow-visible">
          <div className="mx-auto max-w-7xl p-4 md:p-6 print:p-0">{children}</div>
        </main>
        <MobileTabBar {...nav} />
      </div>
    </UnsavedGuardProvider>
  );
}
