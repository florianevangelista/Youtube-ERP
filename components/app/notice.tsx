import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  info: { Icon: Info, className: "bg-muted text-foreground" },
  success: { Icon: CircleCheck, className: "bg-success-soft text-success" },
  warning: { Icon: TriangleAlert, className: "bg-warning-soft text-warning" },
  error: { Icon: CircleX, className: "bg-danger-soft text-danger" },
} as const;

/** Inline message (missing key, warning, result), same look everywhere. */
export function Notice({ variant = "info", className, children }: { variant?: keyof typeof VARIANTS; className?: string; children: React.ReactNode }) {
  const { Icon, className: colors } = VARIANTS[variant];
  return (
    <div role={variant === "error" ? "alert" : undefined} className={cn("flex gap-2 rounded-md p-3 text-sm", colors, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}
