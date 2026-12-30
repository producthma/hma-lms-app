import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { AssignTrainingDialog } from "@/components/training/assign-training-dialog";
import { AssignmentsBrowser } from "@/components/training/assignments-browser";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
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
  const view = parseListView(text(params.view)) ?? "table";
  const rows = await listAssignments(actor, {
    status: text(params.status) as "ASSIGNED" | undefined || undefined,
    source: text(params.source) as "MANAGER" | undefined || undefined,
    overdue: text(params.overdue) === "true",
  });
  const warnings = await overloadWarnings(actor);
  const [courses, people] = await Promise.all([
    prisma.course.findMany({ where: { status: "PUBLISHED" }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    prisma.user.findMany({
      where: actor.departmentId
        ? { departmentId: actor.departmentId, status: "ACTIVE" }
        : { id: actor.id, status: "ACTIVE" },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Assignments"
        actions={<AssignTrainingDialog action={assign} people={people} courses={courses} audience="manager" />}
      />
      {warnings.length > 0 ? (
        <ul className="text-sm">
          {warnings.map((warning) => (
            <li key={warning.user.id}>{warning.user.name} has {warning.activeCount} active trainings, above {warning.warnAt}.</li>
          ))}
        </ul>
      ) : null}
      <AssignmentsBrowser
        view={view}
        courses={courses}
        rows={rows.map((row) => ({
          id: row.id,
          employeeId: row.user.id,
          employeeName: row.user.name,
          courseTitle: row.course.title,
          source: row.source,
          kpiId: row.kpi?.id ?? null,
          kpiName: row.kpi?.name ?? null,
          status: row.status,
          progressPct: row.progressPct,
          deadline: row.deadline ? row.deadline.toISOString().slice(0, 10) : null,
          mandatory: row.mandatory,
          isOverdue: row.isOverdue,
          isLate: row.isLate,
          previouslyCompletedAt: row.previouslyCompletedAt
            ? row.previouslyCompletedAt.toISOString().slice(0, 10)
            : null,
        }))}
      />
    </section>
  );
}

async function assign(formData: FormData): Promise<{ error?: string; assigned?: number; skipped?: number }> {
  "use server";
  const { getCurrentActor: current } = await import("@/server/auth/currentUser");
  const { AppError } = await import("@/server/lib/errors");
  const actor = await current();
  if (!actor) {
    return { error: "Sign in to assign training." };
  }
  const deadline = String(formData.get("deadline") || "");
  try {
    const result = await assignTraining(actor, {
      target: String(formData.get("target") || "") as "DEPARTMENT" | "INDIVIDUALS",
      userIds: formData.getAll("userIds").map(String),
      courseId: String(formData.get("courseId")),
      deadline: deadline || null,
      mandatory: formData.get("mandatory") === "on",
    });
    return { assigned: result.assigned, skipped: result.skipped };
  } catch (error) {
    if (error instanceof AppError) {
      return { error: error.message };
    }
    throw error;
  }
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
