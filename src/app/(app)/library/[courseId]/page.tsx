import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { EnrollButton } from "@/components/training/enroll-button";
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
    <section className="space-y-4">
      <Link href="/library" className="text-sm underline">
        Back to library
      </Link>
      <h1 className="text-2xl font-semibold">{course.title}</h1>
      <p className="text-sm text-muted-foreground">
        {course.category} · {course.durationLabel}
        {course.skillTags.length > 0 ? ` · ${course.skillTags.join(", ")}` : ""}
      </p>
      {course.description ? <p>{course.description}</p> : null}
      <div>
        <h2 className="text-lg font-medium">Contents</h2>
        <ol className="list-decimal pl-5">
          {course.contents.map((item) => (
            <li key={item.id}>{item.title}</li>
          ))}
        </ol>
      </div>
      <div>
        <h2 className="text-lg font-medium">Assessment</h2>
        {course.assessment ? (
          <p className="text-sm">
            {course.assessment.type}. Pass mark {passPct}%. Up to {course.assessment.maxAttempts} attempts.
            {course.assessment.timeLimitMinutes ? ` Time limit ${course.assessment.timeLimitMinutes} minutes.` : ""}
          </p>
        ) : (
          <p className="text-sm">No assessment.</p>
        )}
      </div>
      <div>
        <h2 className="text-lg font-medium">Supports KPIs</h2>
        {course.kpis.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {course.kpis.map((kpi) => (
              <li key={kpi.id}>{kpi.name}</li>
            ))}
          </ul>
        )}
      </div>
      {course.assignmentId ? (
        <Link className="underline" href={`/training/${course.assignmentId}`}>
          Continue
        </Link>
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
