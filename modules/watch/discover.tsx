"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";

type Found = { externalId: string; handle: string | null; displayName: string | null; followerCount: number | null; avatarUrl: string | null };

/** YouTube channel discovery (search.list: 100 quota units per search). */
export function Discover({ search, add }: { search: (q: string) => Promise<ActionResult<Found[]>>; add: (externalId: string) => Promise<ActionResult> }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input aria-label="Rechercher des chaînes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mots-clés de la niche" className="max-w-sm" />
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await search(q);
              if (res.ok) setFound(res.data ?? []);
              else toast.error(res.error);
            })
          }
        >
          {pending ? "Recherche…" : "Chercher (100 unités)"}
        </Button>
      </div>
      {found.map((c) => (
        <div key={c.externalId} className="flex items-center gap-2 rounded-md border p-2 text-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.avatarUrl && <img src={c.avatarUrl} alt="" className="size-8 rounded-full" />}
          <span className="font-medium">{c.displayName}</span>
          <span className="text-muted-foreground">{c.handle}</span>
          <span className="text-xs text-muted-foreground">{c.followerCount != null ? new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(c.followerCount) + " abonnés" : ""}</span>
          <Button
            size="sm"
            className="ml-auto"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await add(c.externalId);
                if (res.ok) {
                  toast.success(res.message ?? "Ajouté");
                  setFound((f) => f.filter((x) => x.externalId !== c.externalId));
                  router.refresh();
                } else toast.error(res.error);
              })
            }
          >
            Suivre
          </Button>
        </div>
      ))}
    </div>
  );
}
