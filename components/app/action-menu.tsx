"use client";

import { useState } from "react";
import { ChevronDown, Ellipsis, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog, type Confirm } from "./confirm-dialog";
import { useUnsavedGuard } from "./unsaved-guard";
import { useServerAction, type ServerAction } from "./use-server-action";

export type MenuAction = { label: string; action: ServerAction; confirm?: Confirm; destructive?: boolean; redirectTo?: string };

/**
 * Menu of server actions. Without `trigger` it is a "⋯" button named by
 * `label`; with it, a visible button carrying that text.
 */
export function ActionMenu({ label, trigger, items }: { label: string; trigger?: string; items: MenuAction[] }) {
  const { pending, run } = useServerAction();
  const { confirmLeave } = useUnsavedGuard();
  const [asking, setAsking] = useState<MenuAction | null>(null);
  const execute = (item: MenuAction) => run(item.action, { redirectTo: item.redirectTo });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size={trigger ? "sm" : "icon-sm"} variant={trigger ? "default" : "ghost"} disabled={pending} aria-busy={pending} aria-label={trigger ? undefined : label}>
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {trigger}
            {!pending && (trigger ? <ChevronDown aria-hidden="true" /> : <Ellipsis aria-hidden="true" />)}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={trigger ? "start" : "end"}>
          {items.map((item) => (
            <DropdownMenuItem key={item.label} variant={item.destructive ? "destructive" : "default"} onSelect={() => (item.confirm ? setAsking(item) : confirmLeave(() => execute(item)))}>
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {asking?.confirm && <ConfirmDialog {...asking.confirm} open onOpenChange={(open) => !open && setAsking(null)} onConfirm={() => execute(asking)} />}
    </>
  );
}
