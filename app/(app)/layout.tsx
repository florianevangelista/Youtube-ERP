import { requireUser, isAppAdmin, listMyBrands } from "@/core/auth/session";
import { menuEntries } from "@/core/modules/registry";
import { AppShell } from "@/components/app/app-shell";
import type { NavEntry } from "@/components/app/brand-nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [brands, admin] = await Promise.all([listMyBrands(), isAppAdmin()]);
  const moduleNav: NavEntry[] = menuEntries().map((m) => ({ path: `m/${m.id}`, label: m.label, icon: m.icon as NavEntry["icon"], order: m.order, group: m.group, mobile: m.mobile }));
  return (
    <AppShell brands={brands} moduleNav={moduleNav} isAdmin={admin} email={user.email}>
      {children}
    </AppShell>
  );
}
