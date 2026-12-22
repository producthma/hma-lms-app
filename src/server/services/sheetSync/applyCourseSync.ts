import { Prisma } from "@prisma/client";

import { prisma } from "@/server/lib/db";

import { planCourseSync, type CourseSyncPlan } from "./planCourseSync";
import type { SheetTabs } from "./types";

export async function applyCourseSync(input: { tabs: SheetTabs; actorId?: string | null }): Promise<CourseSyncPlan> {
  const [courses, content, questions, links, kpis] = await Promise.all([
    prisma.course.findMany({ include: { assessment: true } }),
    prisma.courseContent.findMany({ include: { course: { select: { courseCode: true } } } }),
    prisma.question.findMany({ include: { assessment: { include: { course: { select: { courseCode: true } } } } } }),
    prisma.kpiCourseMapping.findMany({ include: { kpi: { include: { department: true } }, course: true } }),
    prisma.kpi.findMany({ include: { department: { select: { name: true } } } }),
  ]);
  const plan = planCourseSync({
    courses: input.tabs.Courses,
    content: input.tabs.CourseContent,
    questions: input.tabs.QuizQuestions,
    links: input.tabs.KpiCourseLinks,
    dbCourses: courses.map((course) => ({
      id: course.id,
      courseCode: course.courseCode,
      title: course.title,
      description: course.description,
      category: course.category,
      skillTags: course.skillTags,
      durationMinutes: course.durationMinutes,
      status: course.status,
      assessmentType: course.assessment?.type ?? null,
      instructions: course.assessment?.instructions ?? null,
      maxAttempts: course.assessment?.maxAttempts ?? 3,
      timeLimitMinutes: course.assessment?.timeLimitMinutes ?? null,
    })),
    dbContent: content.map((item) => ({
      id: item.id,
      courseCode: item.course.courseCode,
      position: item.position,
      type: item.type,
      title: item.title,
      url: item.url,
      active: item.active,
    })),
    dbQuestions: questions.map((question) => ({
      id: question.id,
      courseCode: question.assessment.course.courseCode,
      questionNo: question.questionNo,
      text: question.text,
      options: Array.isArray(question.options) ? question.options as { id: string; text: string }[] : [],
      correctOptionId: question.correctOptionId,
      points: question.points,
      active: question.active,
    })),
    dbLinks: links.map((link) => ({
      kpiKey: `${link.kpi.department.name.toLowerCase()}::${link.kpi.name.toLowerCase()}`,
      courseCode: link.course.courseCode,
    })),
    kpis: kpis.map((kpi) => ({ departmentName: kpi.department.name, name: kpi.name })),
  });

  const courseIds = new Map<string, string>();
  if (plan.applyCourses) {
    for (const course of plan.courses) {
      const saved = course.existingId
        ? course.changed
          ? await prisma.course.update({
              where: { id: course.existingId },
              data: {
                courseCode: course.courseCode,
                title: course.title,
                description: course.description,
                category: course.category,
                skillTags: course.skillTags,
                durationMinutes: course.durationMinutes,
                status: course.status,
              },
            })
          : { id: course.existingId }
        : await prisma.course.create({
            data: {
              courseCode: course.courseCode,
              title: course.title,
              description: course.description,
              category: course.category,
              skillTags: course.skillTags,
              durationMinutes: course.durationMinutes,
              status: course.status,
            },
          });
      courseIds.set(course.courseCode.toLowerCase(), saved.id);
      const previous = courses.find((item) => item.id === course.existingId);
      if (course.status === "PUBLISHED" && previous?.status !== "PUBLISHED") {
        await prisma.auditLog.create({
          data: {
            actorId: input.actorId ?? null,
            action: "COURSE_PUBLISHED_BY_SYNC",
            entityType: "Course",
            entityId: saved.id,
            before: previous ? { status: previous.status } : undefined,
            after: { courseCode: course.courseCode, status: "PUBLISHED" },
          },
        });
      }
      if (course.assessmentType && (course.changed || !course.existingId)) {
        await prisma.assessment.upsert({
          where: { courseId: saved.id },
          update: {
            type: course.assessmentType,
            instructions: course.instructions,
            maxAttempts: course.maxAttempts,
            timeLimitMinutes: course.timeLimitMinutes,
          },
          create: {
            courseId: saved.id,
            type: course.assessmentType,
            instructions: course.instructions,
            maxAttempts: course.maxAttempts,
            timeLimitMinutes: course.timeLimitMinutes,
          },
        });
      }
    }
  }
  for (const course of courses) {
    courseIds.set(course.courseCode.toLowerCase(), course.id);
  }

  if (plan.applyContent) {
    for (const item of plan.content) {
      const courseId = courseIds.get(item.courseCode.toLowerCase());
      if (!courseId || !item.changed) {
        continue;
      }
      if (item.existingId) {
        await prisma.courseContent.update({
          where: { id: item.existingId },
          data: { type: item.type, title: item.title, url: item.url, active: item.active, position: item.position },
        });
      } else if (item.active) {
        await prisma.courseContent.create({
          data: {
            courseId,
            type: item.type,
            title: item.title,
            url: item.url,
            position: item.position,
            active: true,
          },
        });
      }
    }
  }

  if (plan.applyQuestions) {
    for (const question of plan.questions) {
      const courseId = courseIds.get(question.courseCode.toLowerCase());
      if (!courseId || !question.changed) {
        continue;
      }
      const assessment = await prisma.assessment.findUnique({ where: { courseId } });
      if (!assessment) {
        continue;
      }
      if (question.existingId) {
        await prisma.question.update({
          where: { id: question.existingId },
          data: {
            text: question.text,
            options: question.options as Prisma.InputJsonValue,
            correctOptionId: question.correctOptionId,
            points: question.points,
            active: question.active,
            position: question.questionNo,
          },
        });
      } else if (question.active) {
        await prisma.question.create({
          data: {
            assessmentId: assessment.id,
            questionNo: question.questionNo,
            text: question.text,
            options: question.options as Prisma.InputJsonValue,
            correctOptionId: question.correctOptionId,
            points: question.points,
            active: true,
            position: question.questionNo,
          },
        });
      }
    }
  }

  if (plan.applyLinks) {
    for (const link of plan.links) {
      if (link.existing) {
        continue;
      }
      const [departmentName, kpiName] = link.kpiKey.split("::");
      const kpi = kpis.find((item) => item.department.name.toLowerCase() === departmentName && item.name.toLowerCase() === kpiName);
      const courseId = courseIds.get(link.courseCode.toLowerCase());
      if (!kpi || !courseId) {
        continue;
      }
      await prisma.kpiCourseMapping.create({ data: { kpiId: kpi.id, courseId } });
    }
  }

  return plan;
}
