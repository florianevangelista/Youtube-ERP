"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "./confirm-dialog";

type Guard = {
  setDirty: (id: string, dirty: boolean) => void;
  /** Runs `proceed` at once, or after confirmation when edits are not saved. */
  confirmLeave: (proceed: () => void) => void;
};

const GuardContext = createContext<Guard>({ setDirty: () => {}, confirmLeave: (proceed) => proceed() });

export const useUnsavedGuard = () => useContext(GuardContext);

/** Declares that the calling component holds unsaved edits. */
export function useUnsavedChanges(dirty: boolean) {
  const id = useId();
  const { setDirty } = useUnsavedGuard();
  useEffect(() => {
    setDirty(id, dirty);
    return () => setDirty(id, false);
  }, [id, dirty, setDirty]);
}

type NavigateEvent = Event & { navigationType: string; destination: { key: string } };
type NavigationApi = EventTarget & { traverseTo: (key: string) => unknown };

/**
 * Asks before losing unsaved edits: links, actions using confirmLeave, tab
 * close, and browser back / forward where the Navigation API allows it.
 */
export function UnsavedGuardProvider({ children }: { children: React.ReactNode }) {
  const dirtyIds = useRef(new Set<string>());
  const proceedRef = useRef<(() => void) | null>(null);
  const allowTraverse = useRef(false);
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const setDirty = useCallback((id: string, dirty: boolean) => {
    if (dirty) dirtyIds.current.add(id);
    else dirtyIds.current.delete(id);
  }, []);
  const confirmLeave = useCallback((proceed: () => void) => {
    if (dirtyIds.current.size === 0) return proceed();
    proceedRef.current = proceed;
    setOpen(true);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (dirtyIds.current.size === 0 || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href);
      // Other origins and API routes reload the page: beforeunload covers them.
      if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.href === location.href) return;
      e.preventDefault();
      e.stopPropagation();
      confirmLeave(() => router.push(url.pathname + url.search + url.hash));
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyIds.current.size > 0) e.preventDefault();
    };
    const navigation = (window as unknown as { navigation?: NavigationApi }).navigation;
    const onNavigate = (event: Event) => {
      const e = event as NavigateEvent;
      if (e.navigationType !== "traverse" || !e.cancelable || dirtyIds.current.size === 0) return;
      if (allowTraverse.current) {
        allowTraverse.current = false;
        return;
      }
      e.preventDefault();
      const { key } = e.destination;
      confirmLeave(() => {
        allowTraverse.current = true;
        navigation!.traverseTo(key);
      });
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [confirmLeave, router]);

  const value = useMemo(() => ({ setDirty, confirmLeave }), [setDirty, confirmLeave]);
  return (
    <GuardContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={() => proceedRef.current?.()}
        title="Continuer sans enregistrer ?"
        description="Vos dernières modifications ne sont pas enregistrées. Si vous continuez, elles risquent d'être perdues."
        confirmLabel="Continuer sans enregistrer"
        cancelLabel="Revenir au texte"
      />
    </GuardContext.Provider>
  );
}

/** Bar pinned to the bottom of the screen while edits are pending. */
export function SaveBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="no-print sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-lg border bg-selected p-3 text-sm text-selected-foreground shadow-md">
      <span role="status" className="mr-auto font-medium">Modifications non enregistrées</span>
      {children}
    </div>
  );
}
