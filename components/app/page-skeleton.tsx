import { Skeleton } from "@/components/ui/skeleton";

/** Outline of a screen, shown at once while its data loads. */
export function PageSkeleton() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Chargement de la page</span>
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="hidden h-28 md:block" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
