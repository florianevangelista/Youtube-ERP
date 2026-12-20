"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

export function StatusSelect({ value, options, move }: { value: string; options: [string, string][]; move: (status: string) => Promise<ActionResult> }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <select
      aria-label="Statut"
      disabled={pending}
      className="rounded border bg-background px-1 py-0.5 text-xs"
      value={value}
      onChange={(e) => {
        const status = e.target.value;
        start(async () => {
          const res = await move(status);
          if (!res.ok) toast.error(res.error);
          router.refresh();
        });
      }}
    >
      {options.map(([k, label]) => (
        <option key={k} value={k}>{label}</option>
      ))}
    </select>
  );
}
