"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

/** Form posting to a server action returning ActionResult. */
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
  redirectTo?: string | ((data: unknown) => string);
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
            if (redirectTo) router.push(typeof redirectTo === "function" ? redirectTo(res.data) : redirectTo);
            else router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <fieldset disabled={pending} className="contents">
        {typeof children === "function" ? children(pending) : children}
      </fieldset>
    </form>
  );
}
