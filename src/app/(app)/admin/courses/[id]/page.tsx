import { CourseDetailPage } from "@/components/courses/course-pages";

export const instant = false;

export default async function AdminCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <CourseDetailPage
      params={params}
      courseBasePath="/admin/courses"
      kpiBasePath="/admin/kpis"
    />
  );
}
