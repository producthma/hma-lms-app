import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentActor } from "@/server/auth/currentUser";
import { listReviews } from "@/server/services/attempt.service";

export const instant = false;

export default async function ReviewsPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const rows = await listReviews(actor);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Reviews</h1>
      {rows.length === 0 ? <p>No submissions are waiting.</p> : null}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id}>
            <Link className="underline" href={`/manager/reviews/${row.id}`}>
              {row.user.name} · {row.courseTitle}
            </Link>
            <span className="text-sm text-muted-foreground"> {row.submittedAt?.toISOString().slice(0, 16).replace("T", " ")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
