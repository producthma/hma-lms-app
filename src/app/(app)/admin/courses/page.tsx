import { CoursesCataloguePage } from "@/components/courses/course-pages";

export const instant = false;

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <CoursesCataloguePage
      searchParams={searchParams}
      courseBasePath="/admin/courses"
      kpiBasePath="/admin/kpis"
    />
  );
}
