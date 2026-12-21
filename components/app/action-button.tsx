"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";

type Props = {
  action: () => Promise<ActionResult<unknown>>;
  children: React.ReactNode;
  confirm?: string;
  pendingLabel?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  /** Navigate after success (string) or call back with the data. */
  onDone?: (data: unknown) => void;
  redirectTo?: string;
};

/** Button bound to a server action: pending state, toast, refresh. */
export function ActionButton({ action, children, confirm, pendingLabel, variant, size, className, disabled, onDone, redirectTo }: Props) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={disabled || pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await action();
          if (res.ok) {
            if (res.message) toast.success(res.message);
            onDone?.(res.data);
            if (redirectTo) router.push(redirectTo);
            else router.refresh();
          } else {
            toast.error(res.error);
          }
        });
      }}
    >
      {pending ? (pendingLabel ?? "…") : children}
    </Button>
  );
}
