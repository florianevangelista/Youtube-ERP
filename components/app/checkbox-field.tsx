import { cn } from "@/lib/utils";

/** Native checkbox (works in plain forms) with its label and a comfortable target. */
export function CheckboxField({ children, className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <label className={cn("flex min-h-6 cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-11", className)}>
      <input type="checkbox" className="size-4 shrink-0 accent-primary" {...props} />
      {children}
    </label>
  );
}
