"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

export type ServerAction = () => Promise<ActionResult<unknown>>;

/** Runs a server action: pending state, toast, then redirect or refresh. */
export function useServerAction() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (action: ServerAction, { redirectTo, onDone }: { redirectTo?: string; onDone?: (data: unknown) => void } = {}) =>
    start(async () => {
      const res = await action();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.message) toast.success(res.message);
      onDone?.(res.data);
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    });
  return { pending, run };
}
