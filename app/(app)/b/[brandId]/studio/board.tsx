"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type BoardColumn = { id: string; label: string; count: number; cards: React.ReactNode };

/** Contents by stage: columns on a computer, one stage at a time on a phone. */
export function Board({ columns }: { columns: BoardColumn[] }) {
  const [stage, setStage] = useState(() => (columns.find((c) => c.count > 0) ?? columns[0]!).id);
  return (
    <div>
      <div role="group" aria-label="Étape affichée" className="mb-3 flex gap-2 overflow-x-auto pb-1 md:hidden">
        {columns.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === stage}
            onClick={() => setStage(c.id)}
            className={cn("min-h-11 shrink-0 rounded-full border px-4 text-sm -outline-offset-2", c.id === stage ? "border-transparent bg-selected font-medium text-selected-foreground" : "")}
          >
            {c.label} <span className="tabular-nums">({c.count})</span>
          </button>
        ))}
      </div>
      <div className="gap-3 pb-4 md:flex md:overflow-x-auto">
        {columns.map((c) => (
          <section key={c.id} aria-label={c.label} className={cn("rounded-md bg-muted/50 p-2 md:block md:w-60 md:shrink-0", c.id !== stage && "hidden")}>
            <h2 className="mb-2 hidden items-center justify-between px-1 text-sm font-medium md:flex">
              {c.label} <span className="text-xs font-normal text-muted-foreground tabular-nums">{c.count}</span>
            </h2>
            <div className="space-y-2">{c.count > 0 ? c.cards : <p className="px-1 py-3 text-sm text-muted-foreground md:text-xs">Aucun contenu à cette étape.</p>}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
