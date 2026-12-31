import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for Layout (header and page content) shown while the session loads. */
export function LayoutSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <div className="flex items-center justify-between border-b bg-background px-6 py-3">
        <Skeleton className="h-7 w-24" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-2 h-6 w-72" />
      </div>
    </div>
  );
}
