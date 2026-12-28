"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, type Confirm } from "./confirm-dialog";
import { useUnsavedGuard } from "./unsaved-guard";
import { useServerAction, type ServerAction } from "./use-server-action";

type Props = {
  action: ServerAction;
  children: React.ReactNode;
  confirm?: Confirm;
  pendingLabel?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  /** Navigate after success (string) or call back with the data. */
  onDone?: (data: unknown) => void;
  redirectTo?: string;
};

/** Button bound to a server action: confirmation, pending state, toast, refresh. */
export function ActionButton({ action, children, confirm, pendingLabel, variant, size, className, disabled, onDone, redirectTo }: Props) {
  const { pending, run } = useServerAction();
  const { confirmLeave } = useUnsavedGuard();
  const [asking, setAsking] = useState(false);
  const execute = () => run(action, { onDone, redirectTo });
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={disabled || pending}
        aria-busy={pending}
        onClick={() => (confirm ? setAsking(true) : confirmLeave(execute))}
      >
        {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
        {pending ? (pendingLabel ?? children) : children}
      </Button>
      {confirm && <ConfirmDialog {...confirm} open={asking} onOpenChange={setAsking} onConfirm={execute} />}
    </>
  );
}
