import { redirect } from "next/navigation";

import { ReviewsBrowser } from "@/components/manager/reviews-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listReviews } from "@/server/services/attempt.service";

export const instant = false;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "table";
  const rows = await listReviews(actor);
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Reviews"
        description="Only submissions that no manager can grade."
      />
      <ReviewsBrowser
        view={view}
        reviewBasePath="/admin/reviews"
        rows={rows.map((row) => ({
          id: row.id,
          employeeName: row.user.name,
          courseTitle: row.courseTitle,
          submittedAt: row.submittedAt?.toISOString().slice(0, 16).replace("T", " ") ?? "—",
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
