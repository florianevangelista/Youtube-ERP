"use client";

import { useParams } from "next/navigation";
import { Sidebar } from "./sidebar";
import { buildBrandNav, type NavEntry } from "./brand-nav";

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
  return (
    <div className="flex h-screen">
      <Sidebar brands={brands} currentBrandId={brandId} brandNav={brandId ? buildBrandNav(brandId, moduleNav) : []} isAdmin={isAdmin} email={email} />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl p-6">{children}</div>
      </main>
    </div>
  );
}
