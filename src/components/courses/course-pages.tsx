import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { CoursesBrowser } from "@/components/admin/courses-browser";
import {
  CourseAssessmentEditor,
  CourseContentEditor,
  CourseCreateForm,
  CourseEditor,
} from "@/components/courses/course-forms";
import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { formatDuration } from "@/server/lib/courseRules";
import { AppError } from "@/server/lib/errors";
import { listCatalogue } from "@/server/services/catalogue.service";
import { getEditableCourse } from "@/server/services/course.service";

export async function CoursesCataloguePage({
  searchParams,
  courseBasePath,
  kpiBasePath,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  courseBasePath: string;
  kpiBasePath: string;
}) {
  void kpiBasePath;
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const status = text(params.status);
  const departmentId = text(params.departmentId);
  const view = parseListView(text(params.view)) ?? "table";
  const statusFilter =
    status === "DRAFT" || status === "PUBLISHED" || status === "ARCHIVED" ? status : undefined;
  const courses = await listCatalogue(actor);
  const departments = uniqueDepartments(courses.flatMap((course) => course.departments));
  const visible = courses.filter((course) => {
    if (statusFilter && course.status !== statusFilter) {
      return false;
    }
    if (departmentId && !course.departments.some((department) => department.id === departmentId)) {
      return false;
    }
    return true;
  });
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Courses" />
      <CourseCreateForm detailBasePath={courseBasePath} />
      <form method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="view" value={view} />
        <div className="space-y-1">
          <label className="text-sm" htmlFor="course-status">Status</label>
          <NativeSelect id="course-status" className="w-auto" name="status" defaultValue={status}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <label className="text-sm" htmlFor="course-department">Department</label>
          <NativeSelect id="course-department" className="w-auto" name="departmentId" defaultValue={departmentId}>
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="primary">Filter</Button>
      </form>
      <CoursesBrowser
        view={view}
        courseBasePath={courseBasePath}
        courses={visible.map((course) => ({
          id: course.id,
          title: course.title,
          status: course.status,
          contentCount: course.contentCount,
          assessmentType: course.assessmentType,
          kpis: course.kpis,
          problem: course.problem,
        }))}
      />
    </section>
  );
}

export async function CourseDetailPage({
  params,
  courseBasePath,
  kpiBasePath,
}: {
  params: Promise<{ id: string }>;
  courseBasePath: string;
  kpiBasePath: string;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { id } = await params;
  const course = await loadCourse(actor, id);
  if (!course) {
    notFound();
  }
  const locked = course.status === "ARCHIVED";
  return (
    <section className={uiTokens.page}>
      <BackLink href={courseBasePath}>Back to courses</BackLink>
      <PageHeader
        title={course.title}
        description={`${course.courseCode} · ${formatDuration(course.durationMinutes)}`}
        actions={<StatusBadge status={course.status} />}
      />
      <CourseEditor
        course={course}
        canDelete={actor.role === "ADMIN"}
        cataloguePath={courseBasePath}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Contents</SectionHeading>
          {course.contents.length === 0 ? (
            <EmptyState title="No contents" description="Add at least one content link before publishing." />
          ) : null}
          <CourseContentEditor courseId={course.id} contents={course.contents} locked={locked} />
        </Card>
        <Card>
          <SectionHeading>Mapped KPIs</SectionHeading>
          {course.kpis.length === 0 ? (
            <EmptyState title="No mapped KPIs" description="This course is not linked to a KPI." />
          ) : (
            <ul className="space-y-2 text-sm">
              {course.kpis.map((kpi) => (
                <li key={kpi.id}>
                  <Link className={uiTokens.link} href={`${kpiBasePath}/${kpi.id}`}>
                    {kpi.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card>
        <SectionHeading>Assessment</SectionHeading>
        <CourseAssessmentEditor courseId={course.id} assessment={course.assessment} locked={locked} />
      </Card>
    </section>
  );
}

async function loadCourse(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, id: string) {
  try {
    return await getEditableCourse(actor, id);
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}

function uniqueDepartments(departments: { id: string; name: string }[]) {
  const seen = new Map<string, string>();
  for (const department of departments) {
    seen.set(department.id, department.name);
  }
  return [...seen.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
