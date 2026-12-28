"use client";

import { createContext, useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";
import { SaveBar, useUnsavedChanges } from "./unsaved-guard";

type FormState = { pending: boolean; dirty: boolean; error: { field: string; message: string } | null; reset: () => void };
const FormContext = createContext<FormState>({ pending: false, dirty: false, error: null, reset: () => {} });

/**
 * Form posting to a server action returning ActionResult.
 * `redirectTo` may contain "{data}", replaced by the action's returned value
 * (props must stay serializable when the form is used from a server component).
 * `guard` asks before leaving the page while the form has unsaved input.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  redirectTo,
  onDone,
  guard = false,
}: {
  action: (formData: FormData) => Promise<ActionResult<unknown>>;
  children: React.ReactNode | ((pending: boolean) => React.ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string;
  onDone?: (data: unknown) => void;
  guard?: boolean;
}) {
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<FormState["error"]>(null);
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  useUnsavedChanges(guard && dirty);

  const markInvalid = (field: string | null) => {
    for (const el of ref.current?.querySelectorAll("[aria-invalid=true]") ?? []) el.removeAttribute("aria-invalid");
    const el = field ? ref.current?.elements.namedItem(field) : null;
    if (el instanceof HTMLElement) {
      el.setAttribute("aria-invalid", "true");
      // The fieldset is still disabled during the transition.
      window.setTimeout(() => el.focus(), 50);
    }
  };
  const reset = () => {
    ref.current?.reset();
    setDirty(false);
    setError(null);
    markInvalid(null);
  };

  return (
    <form
      ref={ref}
      className="w-full min-w-0"
      onChange={() => setDirty(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        markInvalid(null);
        start(async () => {
          const res = await action(fd);
          if (res.ok) {
            if (res.message) toast.success(res.message);
            setDirty(false);
            if (resetOnSuccess) ref.current?.reset();
            onDone?.(res.data);
            if (redirectTo) router.push(redirectTo.replace("{data}", encodeURIComponent(String(res.data ?? ""))));
            else router.refresh();
          } else {
            toast.error(res.error);
            if (res.field) {
              setError({ field: res.field, message: res.error });
              markInvalid(res.field);
            }
          }
        });
      }}
    >
      <FormContext.Provider value={{ pending, dirty, error, reset }}>
        <fieldset disabled={pending} className={cn("min-w-0", className)}>
          {typeof children === "function" ? children(pending) : children}
        </fieldset>
      </FormContext.Provider>
    </form>
  );
}

/** Submit button of an ActionForm, with a spinner and a label while it runs. */
export function SubmitButton({ children, pendingLabel, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useContext(FormContext);
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending}>
      {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/** Save / cancel bar of an ActionForm, visible only once something changed. */
export function FormSaveBar({ label }: { label: string }) {
  const { dirty, pending, reset } = useContext(FormContext);
  if (!dirty && !pending) return null;
  return (
    <SaveBar>
      <Button type="button" variant="outline" className="text-foreground" onClick={reset}>Annuler</Button>
      <SubmitButton pendingLabel="Enregistrement…">{label}</SubmitButton>
    </SaveBar>
  );
}

/** Visible label above one control, with help and the server error below it. */
export function Field({ label, name, help, className, children }: { label: string; name?: string; help?: React.ReactNode; className?: string; children: React.ReactNode }) {
  const { error } = useContext(FormContext);
  const message = name && error?.field === name ? error.message : null;
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <label className="grid min-w-0 gap-1.5 text-sm">
        <span className="font-medium">{label}</span>
        {children}
      </label>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}
