import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { EnrollButton } from "@/components/training/enroll-button";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getPassPct } from "@/server/lib/settings";
import { getLibraryCourse } from "@/server/services/library.service";

export const instant = false;

export default async function LibraryCoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { courseId } = await params;
  const loaded = await loadCourse(actor, courseId);
  if (!loaded) {
    notFound();
  }
  const { course, passPct } = loaded;
  return (
    <section className={uiTokens.page}>
      <BackLink href="/library">Back to library</BackLink>
      <PageHeader
        title={course.title}
        description={
          <>
            {course.category} · {course.durationLabel}
            {course.skillTags.length > 0 ? ` · ${course.skillTags.join(", ")}` : ""}
          </>
        }
        actions={<StatusBadge status={course.learnerStatus} />}
      />
      {course.description ? <p>{course.description}</p> : null}
      <Card>
        <SectionHeading>Contents</SectionHeading>
        <ol className="list-decimal pl-5">
          {course.contents.map((item) => (
            <li key={item.id}>{item.title}</li>
          ))}
        </ol>
      </Card>
      <Card>
        <SectionHeading>Assessment</SectionHeading>
        {course.assessment ? (
          <p className="text-sm">
            {course.assessment.type}. Pass mark {passPct}%. Up to {course.assessment.maxAttempts} attempts.
            {course.assessment.timeLimitMinutes ? ` Time limit ${course.assessment.timeLimitMinutes} minutes.` : ""}
          </p>
        ) : (
          <EmptyState title="No assessment" description="This course has no assessment." />
        )}
      </Card>
      <Card>
        <SectionHeading>Supports KPIs</SectionHeading>
        {course.kpis.length === 0 ? (
          <EmptyState title="No linked KPIs" description="This course does not support a KPI." />
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {course.kpis.map((kpi) => (
              <li key={kpi.id}>{kpi.name}</li>
            ))}
          </ul>
        )}
      </Card>
      {course.assignmentId ? (
        <Button variant="primary" nativeButton={false} render={<Link href={`/training/${course.assignmentId}`} />}>
          Continue
        </Button>
      ) : (
        <EnrollButton courseId={course.id} label={course.learnerStatus === "COMPLETED" ? "Enroll again" : "Enroll"} />
      )}
      {course.completedAt ? (
        <p className="text-sm text-muted-foreground">Completed on {course.completedAt.toISOString().slice(0, 10)}.</p>
      ) : null}
    </section>
  );
}

async function loadCourse(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, courseId: string) {
  try {
    const course = await getLibraryCourse(actor, courseId);
    const passPct = await getPassPct();
    return { course, passPct };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      return null;
    }
    throw error;
  }
}
