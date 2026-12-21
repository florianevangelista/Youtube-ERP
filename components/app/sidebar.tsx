"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Clapperboard,
  FileBarChart,
  FileText,
  FlaskConical,
  Fingerprint,
  Globe,
  Image as ImageIcon,
  Kanban,
  LayoutDashboard,
  Library,
  LogOut,
  Plus,
  Radar,
  Settings,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { signOut } from "@/app/login/actions";

const ICONS = {
  LayoutDashboard,
  Radar,
  FileText,
  Type,
  Image: ImageIcon,
  Clapperboard,
  Library,
  FileBarChart,
  Kanban,
  Fingerprint,
  FlaskConical,
  BookOpen,
  Settings,
} as const;

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };

export function Sidebar({
  brands,
  currentBrandId,
  brandNav,
  isAdmin,
  email,
}: {
  brands: { id: string; name: string }[];
  currentBrandId: string | null;
  brandNav: NavItem[];
  isAdmin: boolean;
  email: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <aside className="no-print flex h-screen w-60 shrink-0 flex-col border-r bg-sidebar">
      <div className="border-b p-3">
        <Link href="/" className="mb-2 block text-sm font-semibold">
          Studio multi-marques
        </Link>
        <select
          aria-label="Marque"
          className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
          value={currentBrandId ?? ""}
          onChange={(e) => router.push(e.target.value ? `/b/${e.target.value}` : "/")}
        >
          <option value="">Toutes les marques</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2 text-sm">
        <NavLink href="/" label="Vue d'ensemble" Icon={Globe} active={pathname === "/"} />
        {brandNav.map((item) => {
          const Icon = ICONS[item.icon];
          return <NavLink key={item.href} href={item.href} label={item.label} Icon={Icon} active={active(item.href)} />;
        })}
        <div className="pt-3">
          <NavLink href="/brands/new" label="Nouvelle marque" Icon={Plus} active={active("/brands/new")} />
          {isAdmin && <NavLink href="/settings" label="Réglages globaux" Icon={SlidersHorizontal} active={active("/settings")} />}
        </div>
      </nav>
      <div className="border-t p-3 text-xs text-muted-foreground">
        <div className="mb-2 truncate">{email}</div>
        <form action={signOut}>
          <button type="submit" className="flex items-center gap-1 hover:text-foreground">
            <LogOut className="size-3.5" /> Déconnexion
          </button>
        </form>
      </div>
    </aside>
  );
}

function NavLink({ href, label, Icon, active }: { href: string; label: string; Icon: React.ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent",
        active && "bg-accent font-medium text-accent-foreground",
      )}
    >
      <Icon className="size-4 text-muted-foreground" />
      {label}
    </Link>
  );
}
