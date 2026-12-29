import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  CourseAssessmentEditor,
  CourseContentEditor,
  CourseEditor,
} from "@/components/courses/course-forms";
import { CourseSyncBanner } from "@/components/courses/course-sync-banner";
import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDuration } from "@/server/lib/courseRules";
import { syncedAtDescription } from "@/lib/synced-at";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getEditableCourse } from "@/server/services/course.service";

export const instant = false;

export default async function AdminCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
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
      <BackLink href="/admin/courses">Back to courses</BackLink>
      <PageHeader
        title={course.title}
        description={`${course.courseCode} · ${formatDuration(course.durationMinutes)} · ${await syncedAtDescription()}`}
        actions={<StatusBadge status={course.status} />}
      />
      <CourseSyncBanner />
      <CourseEditor course={course} />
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
                  <Link className={uiTokens.link} href={`/admin/kpis/${kpi.id}`}>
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
