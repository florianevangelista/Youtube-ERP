"use client";

import Link from "next/link";
import { useState } from "react";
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
  Menu,
  Plus,
  Radar,
  Settings,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { NavGroup } from "./brand-nav";
import { LinkPending } from "./link-tabs";
import { useUnsavedGuard } from "./unsaved-guard";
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

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; mobile?: string };

export type NavProps = {
  brands: { id: string; name: string }[];
  currentBrandId: string | null;
  groups: NavGroup[];
  isAdmin: boolean;
  email: string | null;
};

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function BrandSelect({ brands, currentBrandId, className }: Pick<NavProps, "brands" | "currentBrandId"> & { className?: string }) {
  const router = useRouter();
  const { confirmLeave } = useUnsavedGuard();
  return (
    <NativeSelect
      aria-label="Marque"
      className={className}
      value={currentBrandId ?? ""}
      onChange={(e) => {
        const href = e.target.value ? `/b/${e.target.value}` : "/";
        confirmLeave(() => router.push(href));
      }}
    >
      <option value="">Toutes les marques</option>
      {brands.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </NativeSelect>
  );
}

/** Desktop sidebar. */
export function Sidebar(props: NavProps) {
  return (
    <aside className="no-print hidden w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="border-b p-3">
        <Link href="/" className="mb-2 block text-sm font-semibold">
          Studio multi-marques
        </Link>
        <BrandSelect {...props} className="w-full" />
      </div>
      <NavMenu {...props} />
      <Account email={props.email} />
    </aside>
  );
}

/** Phone header: brand switcher. */
export function MobileHeader(props: NavProps) {
  return (
    <header className="no-print flex shrink-0 items-center gap-3 border-b bg-sidebar px-4 py-2 md:hidden">
      <Link href="/" className="flex min-h-11 items-center text-sm font-semibold">Studio</Link>
      <BrandSelect {...props} className="ml-auto w-48" />
    </header>
  );
}

/** Phone tab bar: the screens marked `mobile`, the rest in a panel. */
export function MobileTabBar(props: NavProps) {
  const active = useActive();
  const [open, setOpen] = useState(false);
  const entries: NavItem[] = props.groups.length > 0 ? props.groups.flatMap((g) => g.items.filter((i) => i.mobile)) : [{ href: "/", label: "Vue d'ensemble", icon: "LayoutDashboard" }];
  const item = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] -outline-offset-2";
  return (
    <nav aria-label="Navigation principale" className="no-print flex shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      {entries.map((e) => {
        const Icon = ICONS[e.icon];
        return (
          <Link key={e.href} href={e.href} aria-current={active(e.href) ? "page" : undefined} className={cn(item, active(e.href) ? "font-semibold text-selected-foreground" : "text-muted-foreground")}>
            <Icon className="size-5" aria-hidden="true" />
            <span className="max-w-full truncate">{e.mobile ?? e.label}</span>
          </Link>
        );
      })}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className={cn(item, "text-muted-foreground")}>
          <Menu className="size-5" aria-hidden="true" />
          Plus
        </SheetTrigger>
        {/* Closes when a link is followed. */}
        <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-xl pb-[env(safe-area-inset-bottom)]" onClick={(e) => (e.target as Element).closest("a") && setOpen(false)}>
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
            <SheetDescription className="sr-only">Tous les écrans du studio</SheetDescription>
          </SheetHeader>
          <NavMenu {...props} />
          <Account email={props.email} />
        </SheetContent>
      </Sheet>
    </nav>
  );
}

function NavMenu({ groups, isAdmin }: NavProps) {
  const active = useActive();
  return (
    <nav aria-label="Menu" className="flex-1 overflow-y-auto p-2 text-sm">
      <NavLink href="/" label="Vue d'ensemble" Icon={Globe} active={active("/")} />
      {groups.map((g) => (
        <div key={g.label ?? "main"} className={g.label ? "pt-3" : ""}>
          {g.label && <p className="px-2 pb-1 text-xs text-muted-foreground">{g.label}</p>}
          {g.items.map((i) => (
            <NavLink key={i.href} href={i.href} label={i.label} Icon={ICONS[i.icon]} active={active(i.href)} />
          ))}
        </div>
      ))}
      <div className="mt-3 border-t pt-3">
        <NavLink href="/brands/new" label="Nouvelle marque" Icon={Plus} active={active("/brands/new")} />
        {isAdmin && <NavLink href="/settings" label="Réglages globaux" Icon={SlidersHorizontal} active={active("/settings")} />}
      </div>
    </nav>
  );
}

function Account({ email }: { email: string | null }) {
  return (
    <div className="border-t p-3 text-xs text-muted-foreground">
      <div className="mb-1 truncate">{email}</div>
      <form action={signOut}>
        <button type="submit" className="flex min-h-6 items-center gap-1.5 hover:text-foreground pointer-coarse:min-h-11">
          <LogOut className="size-3.5" aria-hidden="true" /> Déconnexion
        </button>
      </form>
    </div>
  );
}

function NavLink({ href, label, Icon, active }: { href: string; label: string; Icon: React.ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 pointer-coarse:min-h-11",
        active ? "bg-selected font-medium text-selected-foreground" : "hover:bg-accent",
      )}
    >
      <Icon className={cn("size-4", !active && "text-muted-foreground")} />
      {label}
      <LinkPending className="ml-auto" />
    </Link>
  );
}
