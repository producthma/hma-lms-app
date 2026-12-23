import { redirect } from "next/navigation";

import { CoursesBrowser } from "@/components/admin/courses-browser";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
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
  const view = parseListView(text(params.view)) ?? "table";
  const courses = await listCatalogue(
    actor,
    status === "DRAFT" || status === "PUBLISHED" || status === "ARCHIVED" ? status : undefined,
  );
  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Courses"
        description="Read-only catalogue. Courses are maintained in the Google Sheet."
      />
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
        <Button type="submit" variant="primary">Filter</Button>
      </form>
      <CoursesBrowser
        view={view}
        courses={courses.map((course) => ({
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

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
