import { redirect } from "next/navigation";

import { AssignmentActions } from "@/components/training/assignment-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCurrentActor } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";
import { listAssignments, assignTraining, overloadWarnings } from "@/server/services/assignment.service";

export const instant = false;

export default async function ManagerAssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const rows = await listAssignments(actor, {
    status: text(params.status) as "ASSIGNED" | undefined || undefined,
    source: text(params.source) as "MANAGER" | undefined || undefined,
    overdue: text(params.overdue) === "true",
  });
  const warnings = await overloadWarnings(actor);
  const [courses, people] = await Promise.all([
    prisma.course.findMany({ where: { status: "PUBLISHED" }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    prisma.user.findMany({
      where: actor.role === "ADMIN" ? { status: "ACTIVE" } : { managerId: actor.id, status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Assignments</h1>
      {warnings.length > 0 ? (
        <ul className="text-sm">
          {warnings.map((warning) => (
            <li key={warning.user.id}>{warning.user.name} has {warning.activeCount} active trainings, above {warning.warnAt}.</li>
          ))}
        </ul>
      ) : null}
      <form className="flex flex-wrap gap-2" action={assign}>
        <select className="rounded border px-2 py-1" name="userId" required aria-label="Employee">
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <select className="rounded border px-2 py-1" name="courseId" required aria-label="Course">
          {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select>
        <input className="rounded border px-2 py-1" name="deadline" type="date" aria-label="Deadline" />
        <button className="rounded border px-3 py-1" type="submit">Assign training</button>
      </form>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Employee</TableHead>
            <TableHead>Course</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>KPI</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>{row.user.name}</TableCell>
              <TableCell>
                {row.course.title}
                {row.previouslyCompletedAt ? <p className="text-xs text-muted-foreground">Previously completed on {row.previouslyCompletedAt.toISOString().slice(0, 10)}</p> : null}
                {row.isOverdue ? <p className="text-xs">Overdue</p> : null}
                {row.isLate ? <p className="text-xs">Completed late</p> : null}
              </TableCell>
              <TableCell>{row.source}</TableCell>
              <TableCell>{row.kpi?.name ?? "—"}</TableCell>
              <TableCell>{row.status}</TableCell>
              <TableCell>{row.progressPct}%</TableCell>
              <TableCell>
                <AssignmentActions assignmentId={row.id} status={row.status} courses={courses} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

async function assign(formData: FormData) {
  "use server";
  const { getCurrentActor: current } = await import("@/server/auth/currentUser");
  const actor = await current();
  if (!actor) {
    return;
  }
  const deadline = String(formData.get("deadline") || "");
  await assignTraining(actor, {
    userId: String(formData.get("userId")),
    courseId: String(formData.get("courseId")),
    deadline: deadline || null,
  });
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
