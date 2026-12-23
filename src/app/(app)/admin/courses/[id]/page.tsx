import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getCatalogueCourse } from "@/server/services/catalogue.service";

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
  return (
    <section className={uiTokens.page}>
      <BackLink href="/admin/courses">Back to courses</BackLink>
      <PageHeader
        title={course.title}
        description={`${course.courseCode} · ${course.durationLabel}. Read-only.`}
        actions={<StatusBadge status={course.status} />}
      />
      {course.problem ? <p className="text-sm">Problems: {course.problem}</p> : null}
      {course.description ? <p>{course.description}</p> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Contents</SectionHeading>
          {course.contents.length === 0 ? (
            <EmptyState title="No contents" description="This course has no content items." />
          ) : (
            <ul className="space-y-2 text-sm">
              {course.contents.map((item) => (
                <li key={item.id}>
                  {item.position}. {item.title} ({item.type}){" "}
                  <a className={uiTokens.link} href={item.url} target="_blank" rel="noreferrer">
                    {item.url}
                  </a>
                  {item.active ? "" : " · inactive"}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <SectionHeading>Mapped KPIs</SectionHeading>
          {course.kpis.length === 0 ? (
            <EmptyState title="No mapped KPIs" description="This course is not linked to a KPI." />
          ) : (
            <ul className="space-y-2 text-sm">
              {course.kpis.map((kpi) => (
                <li key={kpi.id}>
                  <Link className={uiTokens.link} href={`/kpis/${kpi.id}`}>
                    {kpi.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card>
        <SectionHeading>Quiz preview</SectionHeading>
        {course.assessment && course.assessment.questions.length > 0 ? (
          <ul className="space-y-3 text-sm">
            {course.assessment.questions.map((question) => (
              <li key={question.id}>
                <p>
                  {question.questionNo}. {question.text}
                  {question.active ? "" : " (inactive)"}
                </p>
                <ul className="list-disc pl-5">
                  {optionsOf(question.options).map((option) => (
                    <li key={option.id}>
                      {option.id}. {option.text}
                      {option.id === question.correctOptionId ? " (correct)" : ""}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : course.assessment ? (
          <EmptyState title="No questions yet" description="This assessment has no questions to preview." />
        ) : (
          <EmptyState title="No assessment" description="This course has no quiz or submission." />
        )}
      </Card>
    </section>
  );
}

function optionsOf(value: unknown): { id: string; text: string }[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((option) => {
    if (option && typeof option === "object" && "id" in option && "text" in option) {
      return [{ id: String(option.id), text: String(option.text) }];
    }
    return [];
  });
}

async function loadCourse(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, id: string) {
  try {
    return await getCatalogueCourse(actor, id);
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}
