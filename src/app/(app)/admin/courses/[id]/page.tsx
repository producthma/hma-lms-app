import Link from "next/link";
import { notFound, redirect } from "next/navigation";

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
    <section className="space-y-4">
      <Link href="/admin/courses" className="text-sm underline">Back to courses</Link>
      <h1 className="text-2xl font-semibold">{course.title}</h1>
      <p className="text-sm text-muted-foreground">
        {course.courseCode} · {course.status} · {course.durationLabel}. Read-only.
      </p>
      {course.problem ? <p className="text-sm">Problems: {course.problem}</p> : null}
      {course.description ? <p>{course.description}</p> : null}
      <div>
        <h2 className="text-lg font-medium">Contents</h2>
        <ul className="space-y-1 text-sm">
          {course.contents.map((item) => (
            <li key={item.id}>
              {item.position}. {item.title} ({item.type}){" "}
              <a className="underline" href={item.url} target="_blank" rel="noreferrer">{item.url}</a>
              {item.active ? "" : " · inactive"}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="text-lg font-medium">Quiz preview</h2>
        {course.assessment ? (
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
        ) : (
          <p className="text-sm">No assessment.</p>
        )}
      </div>
      <div>
        <h2 className="text-lg font-medium">Mapped KPIs</h2>
        <ul className="list-disc pl-5 text-sm">
          {course.kpis.map((kpi) => (
            <li key={kpi.id}>
              <Link className="underline" href={`/kpis/${kpi.id}`}>{kpi.name}</Link>
            </li>
          ))}
        </ul>
      </div>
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
