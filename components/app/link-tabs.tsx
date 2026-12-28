"use client";

import Link, { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type LinkTab = { href: string; label: string; active: boolean };

/** Spinner shown while the page behind the enclosing link loads. */
export function LinkPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return pending ? <LoaderCircle aria-hidden="true" className={cn("size-3.5 animate-spin", className)} /> : null;
}

/** Tabs that are links (each one has its URL). Scrolls sideways on phones. */
export function LinkTabs({ tabs, label }: { tabs: LinkTab[]; label: string }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm whitespace-nowrap -outline-offset-2 pointer-coarse:min-h-11",
            t.active ? "border-primary font-medium text-selected-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/** Rounded filter link; the selected one is filled. */
export function ChipLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-3 text-sm pointer-coarse:min-h-11",
        active ? "border-transparent bg-selected font-medium text-selected-foreground" : "hover:bg-accent",
      )}
    >
      {children}
      <LinkPending />
    </Link>
  );
}
