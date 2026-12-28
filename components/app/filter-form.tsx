"use client";

import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Filters kept in the URL. Choices apply at once; text applies with Enter. */
export function FilterForm({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, start] = useTransition();

  // Back / forward: the fields follow the URL.
  useEffect(() => {
    for (const el of ref.current?.elements ?? []) {
      if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = searchParams.get(el.name) === el.value;
      else if ((el instanceof HTMLSelectElement || el instanceof HTMLInputElement) && el.name && searchParams.has(el.name)) el.value = searchParams.get(el.name)!;
      else if (el instanceof HTMLSelectElement) el.value = [...el.options].find((o) => o.defaultSelected)?.value ?? el.options[0]?.value ?? "";
      else if (el instanceof HTMLInputElement) el.value = "";
    }
  }, [searchParams]);

  const apply = () => {
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(ref.current!)) if (typeof value === "string" && value) query.set(key, value);
    start(() => router.push(query.size ? `${pathname}?${query}` : pathname));
  };

  return (
    <form
      ref={ref}
      role="search"
      className={cn("flex flex-wrap items-center gap-2", className)}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      onChange={(e) => {
        const el = e.target as HTMLElement;
        if (el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && el.type === "checkbox")) apply();
      }}
    >
      {children}
      <span role="status" className="inline-flex size-4">
        {pending && (
          <>
            <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Mise à jour des résultats</span>
          </>
        )}
      </span>
    </form>
  );
}
