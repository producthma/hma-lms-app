import { CoursesCataloguePage } from "@/components/courses/course-pages";

export const instant = false;

export default async function ManagerCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <CoursesCataloguePage
      searchParams={searchParams}
      courseBasePath="/manager/courses"
      kpiBasePath="/manager/kpis"
    />
  );
}
