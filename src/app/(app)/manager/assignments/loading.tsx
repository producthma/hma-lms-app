import { TableSkeleton } from "@/components/shared/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { uiTokens } from "@/lib/ui-tokens";

export default function AssignmentsLoading() {
  return (
    <section className={uiTokens.page} aria-busy="true" aria-live="polite">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
      </div>
      <TableSkeleton columns={8} />
    </section>
  );
}
