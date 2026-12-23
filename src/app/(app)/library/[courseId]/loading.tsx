import { Skeleton } from "@/components/ui/skeleton";
import { uiTokens } from "@/lib/ui-tokens";

export default function LibraryCourseLoading() {
  return (
    <section className={uiTokens.page} aria-busy="true" aria-live="polite">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-48" />
      <div className={`${uiTokens.card} space-y-3`}>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </section>
  );
}
