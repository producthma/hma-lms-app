import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { formatDuration } from "@/server/lib/courseRules";

export async function listCatalogue(actor: Actor, status?: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  assertAdmin(actor);
  const [courses, problems] = await Promise.all([
    prisma.course.findMany({
      where: { status },
      include: {
        contents: { where: { active: true }, select: { id: true } },
        assessment: { select: { type: true } },
        kpiMappings: { include: { kpi: { select: { name: true, department: { select: { id: true, name: true } } } } } },
      },
      orderBy: { title: "asc" },
    }),
    latestProblems(),
  ]);
  return courses.map((course) => ({
    id: course.id,
    courseCode: course.courseCode,
    title: course.title,
    status: course.status,
    category: course.category,
    durationLabel: formatDuration(course.durationMinutes),
    contentCount: course.contents.length,
    assessmentType: course.assessment?.type ?? null,
    kpis: course.kpiMappings.map((link) => link.kpi.name),
    departments: uniqueDepartments(course.kpiMappings.map((link) => link.kpi.department)),
    problem: problems.get(course.courseCode) ?? null,
  }));
}

export async function getCatalogueCourse(actor: Actor, id: string) {
  assertAdmin(actor);
  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      contents: { orderBy: { position: "asc" } },
      assessment: { include: { questions: { orderBy: { questionNo: "asc" } } } },
      kpiMappings: { include: { kpi: { select: { id: true, name: true } } } },
    },
  });
  if (!course) {
    throw new AppError("NOT_FOUND", "Course not found");
  }
  const problems = await latestProblems();
  return {
    id: course.id,
    courseCode: course.courseCode,
    title: course.title,
    description: course.description,
    status: course.status,
    category: course.category,
    skillTags: course.skillTags,
    durationLabel: formatDuration(course.durationMinutes),
    problem: problems.get(course.courseCode) ?? null,
    contents: course.contents.map((item) => ({
      id: item.id,
      position: item.position,
      title: item.title,
      type: item.type,
      url: item.url,
      active: item.active,
    })),
    assessment: course.assessment
      ? {
          type: course.assessment.type,
          instructions: course.assessment.instructions,
          maxAttempts: course.assessment.maxAttempts,
          questions: course.assessment.questions.map((question) => ({
            id: question.id,
            questionNo: question.questionNo,
            text: question.text,
            active: question.active,
            options: question.options,
            correctOptionId: question.correctOptionId,
          })),
        }
      : null,
    kpis: course.kpiMappings.map((link) => link.kpi),
  };
}

async function latestProblems(): Promise<Map<string, string>> {
  const run = await prisma.syncRun.findFirst({
    orderBy: { startedAt: "desc" },
    include: { issues: { where: { code: "COURSE_NOT_PUBLISHABLE" } } },
  });
  const problems = new Map<string, string>();
  for (const issue of run?.issues ?? []) {
    if (issue.rowKey) {
      problems.set(issue.rowKey, issue.message);
    }
  }
  return problems;
}

function uniqueDepartments(departments: { id: string; name: string }[]) {
  const seen = new Map<string, string>();
  for (const department of departments) {
    seen.set(department.id, department.name);
  }
  return [...seen.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function assertAdmin(actor: Actor) {
  if (actor.role !== "ADMIN" && actor.role !== "MANAGER") {
    throw new AppError("FORBIDDEN", "Admins and managers can view the course catalogue");
  }
}
