import { redirect } from "next/navigation";

import { CoursesBrowser } from "@/components/admin/courses-browser";
import { CourseCreateForm } from "@/components/courses/course-forms";
import { CourseSyncBanner } from "@/components/courses/course-sync-banner";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listCatalogue } from "@/server/services/catalogue.service";

export const instant = false;

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
      <PageHeader title="Courses" description={await syncedAtDescription()} />
      <CourseSyncBanner />
      <CourseCreateForm />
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
