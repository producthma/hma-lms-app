import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentActor } from "@/server/auth/currentUser";
import { listAssignments } from "@/server/services/assignment.service";

export const instant = false;

export default async function TrainingPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const rows = await listAssignments(actor, { mine: true });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">My Training</h1>
      {rows.length === 0 ? <p>You have no training yet. The library is open for self-enrolment.</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-xl border p-4">
            <Link className="font-medium underline" href={`/training/${row.id}`}>{row.course.title}</Link>
            <p className="text-sm text-muted-foreground">
              {row.status} · {row.source}{row.kpi ? ` · ${row.kpi.name}` : ""} · {row.progressPct}% viewed
              {row.isOverdue ? " · Overdue" : ""}
              {row.isLate ? " · Completed late" : ""}
              {row.bestScorePct != null ? ` · Best ${row.bestScorePct}%` : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
