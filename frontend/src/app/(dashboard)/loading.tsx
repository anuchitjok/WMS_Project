import { Skeleton } from '@/components/ui/skeleton';

/**
 * Route-level loading UI. The audit found no `loading.tsx` anywhere: moving
 * between pages left the previous screen in place with no sign that anything
 * was happening until the new chunk had loaded (Nielsen heuristic 1, visibility
 * of system status).
 *
 * This is the page shell — header band, toolbar, table — not a spinner, so the
 * layout does not jump when the real content arrives.
 */
export default function Loading() {
  return (
    <div className="space-y-4 p-4 sm:p-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-64" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-control w-56" />
        <Skeleton className="h-control w-32" />
        <Skeleton className="h-control w-32" />
      </div>
      <div className="rounded-xl border border-border bg-card">
        <Skeleton className="h-9 rounded-t-xl rounded-b-none" />
        <div className="space-y-px p-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      </div>
    </div>
  );
}
