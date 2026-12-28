"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionResult } from "@/lib/action";

export function StatusSelect({ value, options, move, label = "Statut" }: { value: string; options: [string, string][]; move: (status: string) => Promise<ActionResult>; label?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <NativeSelect
      aria-label={label}
      size="sm"
      disabled={pending}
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
    </NativeSelect>
  );
}
