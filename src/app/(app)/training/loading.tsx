import { CardGridSkeleton } from "@/components/shared/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { uiTokens } from "@/lib/ui-tokens";

export default function TrainingLoading() {
  return (
    <section className={uiTokens.page} aria-busy="true" aria-live="polite">
      <Skeleton className="h-8 w-48" />
      <CardGridSkeleton />
    </section>
  );
}
