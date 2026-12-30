import { CourseDetailPage } from "@/components/courses/course-pages";

export const instant = false;

export default async function ManagerCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <CourseDetailPage
      params={params}
      courseBasePath="/manager/courses"
      kpiBasePath="/manager/kpis"
    />
  );
}
