import { CardGridSkeleton, TableSkeleton } from "@/components/shared/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { uiTokens } from "@/lib/ui-tokens";

export function RouteLoading({
  variant = "page",
}: {
  variant?: "page" | "list" | "detail" | "dashboard" | "auth";
}) {
  if (variant === "auth") {
    return (
      <div className={`${uiTokens.card} space-y-4`} aria-busy="true" aria-live="polite">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-11 w-full md:h-8" />
        <Skeleton className="h-11 w-full md:h-8" />
        <Skeleton className="h-11 w-full md:h-8" />
      </div>
    );
  }

  return (
    <section className={uiTokens.page} aria-busy="true" aria-live="polite">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-72" />
      {variant === "dashboard" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : null}
      {variant === "list" ? <TableSkeleton /> : <CardGridSkeleton cards={variant === "detail" ? 2 : 4} />}
    </section>
  );
}
