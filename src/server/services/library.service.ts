import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import {
  filterLibrary,
  formatDuration,
  visibleInLibrary,
  type ContentKind,
  type LibraryCourse,
} from "@/server/lib/courseRules";

const activeStatuses = ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] as const;

export async function listLibrary(
  actor: Actor,
  filters: {
    q?: string;
    category?: string;
    skill?: string;
    format?: ContentKind;
    durationMax?: number;
    kpiId?: string;
    departmentId?: string;
    sort?: "title" | "newest" | "duration";
  },
) {
  const rows = await loadPublished(actor.id);
  return filterLibrary(rows, filters).map((course) => ({
    ...course,
    durationLabel: formatDuration(course.durationMinutes),
    learnerStatus: rows.find((item) => item.id === course.id)?.learnerStatus ?? "NOT_STARTED",
    assignmentId: rows.find((item) => item.id === course.id)?.assignmentId ?? null,
  }));
}

export async function getLibraryCourse(actor: Actor, courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      contents: { where: { active: true }, orderBy: { position: "asc" } },
      assessment: { select: { type: true, maxAttempts: true, timeLimitMinutes: true, instructions: true } },
      kpiMappings: { include: { kpi: { select: { id: true, name: true } } } },
      assignments: { where: { userId: actor.id }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!course || !visibleInLibrary(course.status)) {
    throw new AppError("NOT_FOUND", "Course not found");
  }
  const learner = learnerState(course.assignments);
  return {
    id: course.id,
    courseCode: course.courseCode,
    title: course.title,
    description: course.description,
    category: course.category,
    skillTags: course.skillTags,
    durationMinutes: course.durationMinutes,
    durationLabel: formatDuration(course.durationMinutes),
    contents: course.contents.map((item) => ({ id: item.id, title: item.title, type: item.type })),
    assessment: course.assessment
      ? {
          type: course.assessment.type,
          maxAttempts: course.assessment.maxAttempts,
          timeLimitMinutes: course.assessment.timeLimitMinutes,
          instructions: course.assessment.instructions,
        }
      : null,
    kpis: course.kpiMappings.map((link) => link.kpi),
    learnerStatus: learner.status,
    assignmentId: learner.assignmentId,
    completedAt: learner.completedAt,
  };
}

async function loadPublished(userId: string): Promise<(LibraryCourse & { learnerStatus: string; assignmentId: string | null })[]> {
  const courses = await prisma.course.findMany({
    where: { status: "PUBLISHED" },
    include: {
      contents: { where: { active: true }, select: { type: true } },
      kpiMappings: { include: { kpi: { select: { id: true, departmentId: true } } } },
      assignments: { where: { userId }, orderBy: { createdAt: "desc" } },
    },
  });
  return courses.map((course) => {
    const learner = learnerState(course.assignments);
    return {
      id: course.id,
      title: course.title,
      category: course.category,
      skillTags: course.skillTags,
      durationMinutes: course.durationMinutes,
      status: course.status,
      createdAt: course.createdAt.toISOString(),
      formats: [...new Set(course.contents.map((item) => item.type))],
      kpiIds: course.kpiMappings.map((link) => link.kpi.id),
      departmentIds: [...new Set(course.kpiMappings.map((link) => link.kpi.departmentId))],
      learnerStatus: learner.status,
      assignmentId: learner.assignmentId,
    };
  });
}

function learnerState(assignments: { id: string; status: string; completedAt: Date | null }[]) {
  const active = assignments.find((assignment) => activeStatuses.includes(assignment.status as (typeof activeStatuses)[number]));
  if (active) {
    return {
      status: active.status === "ASSIGNED" ? "NOT_STARTED" : "IN_PROGRESS",
      assignmentId: active.id,
      completedAt: null,
    };
  }
  const completed = assignments.find((assignment) => assignment.status === "COMPLETED");
  if (completed) {
    return { status: "COMPLETED", assignmentId: null, completedAt: completed.completedAt };
  }
  return { status: "NOT_STARTED", assignmentId: null, completedAt: null };
}
