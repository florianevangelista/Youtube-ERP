"use client";

import { createContext, useContext, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";

const PendingContext = createContext(false);

/**
 * Form posting to a server action returning ActionResult.
 * `redirectTo` may contain "{data}", replaced by the action's returned value
 * (props must stay serializable when the form is used from a server component).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  redirectTo,
  onDone,
}: {
  action: (formData: FormData) => Promise<ActionResult<unknown>>;
  children: React.ReactNode | ((pending: boolean) => React.ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string;
  onDone?: (data: unknown) => void;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          if (res.ok) {
            if (res.message) toast.success(res.message);
            if (resetOnSuccess) ref.current?.reset();
            onDone?.(res.data);
            if (redirectTo) router.push(redirectTo.replace("{data}", encodeURIComponent(String(res.data ?? ""))));
            else router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <PendingContext.Provider value={pending}>
        <fieldset disabled={pending} className="contents">
          {typeof children === "function" ? children(pending) : children}
        </fieldset>
      </PendingContext.Provider>
    </form>
  );
}

/** Submit button of an ActionForm, with a label while the action runs. */
export function SubmitButton({ children, pendingLabel, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
