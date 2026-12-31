import { PrismaClient, type AssessmentType, type ContentType, type CourseStatus } from "@prisma/client";
import bcrypt from "bcrypt";

import { getCycleBounds } from "../src/server/lib/cycles";
import { settingDefaults, settingKeys } from "../src/server/lib/settings";

/**
 * Dev seed writes the fixture records directly.
 * Accounts that should be able to sign in then get DevPassword1.
 * sales.pending@example.com stays without a password.
 */
const DEV_PASSWORD = "DevPassword1";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: settingDefaults[key] },
    });
  }

  const sales = await upsertDepartment("Sales");
  const engineering = await upsertDepartment("Engineering");

  const admin = await upsertUser({
    email: "admin@example.com",
    name: "Avery Admin",
    role: "ADMIN",
    employeeCode: "A1",
  });
  const salesManager = await upsertUser({
    email: "sales.manager@example.com",
    name: "Sam Sales",
    role: "MANAGER",
    departmentId: sales.id,
    jobTitle: "Manager",
    employeeCode: "S1",
  });
  const engManager = await upsertUser({
    email: "eng.manager@example.com",
    name: "Eden Engineering",
    role: "MANAGER",
    departmentId: engineering.id,
    jobTitle: "Manager",
    employeeCode: "E1",
  });
  await prisma.department.update({ where: { id: sales.id }, data: { managerId: salesManager.id } });
  await prisma.department.update({ where: { id: engineering.id }, data: { managerId: engManager.id } });

  await upsertUser({
    email: "sales.employee@example.com",
    name: "Riley Sales",
    role: "EMPLOYEE",
    departmentId: sales.id,
    managerId: salesManager.id,
    employeeCode: "S2",
  });
  await upsertUser({
    email: "sales.pending@example.com",
    name: "Parker Pending",
    role: "EMPLOYEE",
    departmentId: sales.id,
    managerId: salesManager.id,
    employeeCode: "S3",
  });
  await upsertUser({
    email: "eng.employee@example.com",
    name: "Jordan Engineering",
    role: "EMPLOYEE",
    departmentId: engineering.id,
    managerId: engManager.id,
    employeeCode: "E2",
  });
  await upsertUser({
    email: "former.employee@example.com",
    name: "Frankie Former",
    role: "EMPLOYEE",
    departmentId: sales.id,
    managerId: salesManager.id,
    employeeCode: "S4",
    status: "INACTIVE",
  });

  const calls = await prisma.kpi.upsert({
    where: { departmentId_name: { departmentId: sales.id, name: "Calls" } },
    update: {},
    create: {
      departmentId: sales.id,
      name: "Calls",
      unit: "count",
      direction: "HIGHER_IS_BETTER",
      target: 100,
      thresholdPct: 80,
      frequency: "MONTHLY",
      status: "ACTIVE",
    },
  });
  const meetings = await prisma.kpi.upsert({
    where: { departmentId_name: { departmentId: sales.id, name: "Meetings" } },
    update: {},
    create: {
      departmentId: sales.id,
      name: "Meetings",
      unit: "count",
      direction: "HIGHER_IS_BETTER",
      target: 20,
      thresholdPct: 80,
      frequency: "MONTHLY",
      status: "ACTIVE",
    },
  });

  const courses: {
    courseCode: string;
    title: string;
    description: string;
    category: string;
    skillTags: string[];
    durationMinutes: number;
    status: CourseStatus;
    assessmentType: AssessmentType;
    instructions?: string;
    timeLimitMinutes?: number;
    content?: { type: ContentType; title: string; url: string };
    question?: { text: string; options: { id: string; text: string }[]; correctOptionId: string };
  }[] = [
    {
      courseCode: "CS-101",
      title: "Objection handling",
      description: "How to answer a price objection.",
      category: "Sales",
      skillTags: ["closing", "objections"],
      durationMinutes: 45,
      status: "PUBLISHED",
      assessmentType: "QUIZ",
      content: { type: "VIDEO", title: "Opening", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
      question: {
        text: "What comes first?",
        options: [
          { id: "a", text: "Listen" },
          { id: "b", text: "Discount" },
          { id: "c", text: "Leave" },
        ],
        correctOptionId: "a",
      },
    },
    {
      courseCode: "CS-102",
      title: "Discovery calls",
      description: "Write a discovery summary.",
      category: "Sales",
      skillTags: ["discovery"],
      durationMinutes: 30,
      status: "PUBLISHED",
      assessmentType: "SUBMISSION",
      instructions: "Submit a call summary.",
      content: { type: "DOCUMENT", title: "Call notes template", url: "https://example.com/discovery.pdf" },
    },
    {
      courseCode: "CS-103",
      title: "Coaching notes",
      description: "Still being written.",
      category: "Sales",
      skillTags: ["coaching"],
      durationMinutes: 20,
      status: "DRAFT",
      assessmentType: "QUIZ",
    },
    {
      courseCode: "CS-104",
      title: "Old playbook",
      description: "Kept for people already enrolled.",
      category: "Sales",
      skillTags: ["playbook"],
      durationMinutes: 15,
      status: "ARCHIVED",
      assessmentType: "QUIZ",
      content: { type: "LINK", title: "Archived notes", url: "https://example.com/old" },
      question: {
        text: "Where is the old playbook?",
        options: [
          { id: "a", text: "Archive" },
          { id: "b", text: "Inbox" },
        ],
        correctOptionId: "a",
      },
    },
    {
      courseCode: "CS-105",
      title: "Product demo",
      description: "Watch the launch film.",
      category: "Product",
      skillTags: ["demo"],
      durationMinutes: 12,
      status: "PUBLISHED",
      assessmentType: "SUBMISSION",
      instructions: "Describe the demo.",
      content: { type: "VIDEO", title: "Launch film", url: "https://youtu.be/dQw4w9WgXcQ" },
    },
    {
      courseCode: "CS-106",
      title: "Drive policy",
      description: "Read the shared policy.",
      category: "Compliance",
      skillTags: ["policy"],
      durationMinutes: 10,
      status: "PUBLISHED",
      assessmentType: "SUBMISSION",
      instructions: "Confirm you read it.",
      content: { type: "DOCUMENT", title: "Policy", url: "https://drive.google.com/file/d/policy123/view" },
    },
    {
      courseCode: "CS-107",
      title: "Field article",
      description: "Open the article.",
      category: "Product",
      skillTags: ["research"],
      durationMinutes: 8,
      status: "PUBLISHED",
      assessmentType: "SUBMISSION",
      instructions: "Note one idea.",
      content: { type: "LINK", title: "Article", url: "https://example.com/article" },
    },
    {
      courseCode: "CS-108",
      title: "Pricing quiz",
      description: "Check pricing rules.",
      category: "Sales",
      skillTags: ["pricing"],
      durationMinutes: 20,
      status: "PUBLISHED",
      assessmentType: "QUIZ",
      timeLimitMinutes: 15,
      content: { type: "DOCUMENT", title: "Price list", url: "https://example.com/prices.pdf" },
      question: {
        text: "A discount needs what?",
        options: [
          { id: "a", text: "Approval" },
          { id: "b", text: "Nothing" },
        ],
        correctOptionId: "a",
      },
    },
    {
      courseCode: "CS-109",
      title: "Pipeline basics 🚀",
      description: "A short start.",
      category: "Onboarding",
      skillTags: ["pipeline"],
      durationMinutes: 0,
      status: "PUBLISHED",
      assessmentType: "SUBMISSION",
      instructions: "List your pipeline.",
      content: { type: "LINK", title: "Pipeline checklist", url: "https://example.com/pipeline" },
    },
    {
      courseCode: "CS-110",
      title: "Unfinished course",
      description: "Published in the sheet without content.",
      category: "Sales",
      skillTags: [],
      durationMinutes: 0,
      status: "DRAFT",
      assessmentType: "QUIZ",
    },
  ];

  const courseIds = new Map<string, string>();
  for (const course of courses) {
    const saved = await prisma.course.upsert({
      where: { courseCode: course.courseCode },
      update: {},
      create: {
        courseCode: course.courseCode,
        title: course.title,
        description: course.description,
        category: course.category,
        skillTags: course.skillTags,
        durationMinutes: course.durationMinutes,
        status: course.status,
      },
    });
    courseIds.set(course.courseCode, saved.id);
    const assessment = await prisma.assessment.upsert({
      where: { courseId: saved.id },
      update: {},
      create: {
        courseId: saved.id,
        type: course.assessmentType,
        instructions: course.instructions ?? null,
        maxAttempts: 3,
        timeLimitMinutes: course.timeLimitMinutes ?? null,
      },
    });
    if (course.content) {
      await prisma.courseContent.upsert({
        where: { courseId_position: { courseId: saved.id, position: 1 } },
        update: {},
        create: {
          courseId: saved.id,
          position: 1,
          type: course.content.type,
          title: course.content.title,
          url: course.content.url,
        },
      });
    }
    if (course.question) {
      await prisma.question.upsert({
        where: { assessmentId_questionNo: { assessmentId: assessment.id, questionNo: 1 } },
        update: {},
        create: {
          assessmentId: assessment.id,
          questionNo: 1,
          position: 1,
          text: course.question.text,
          options: course.question.options,
          correctOptionId: course.question.correctOptionId,
          points: 1,
        },
      });
    }
  }

  const salesPeople = await prisma.user.findMany({
    where: { departmentId: sales.id, role: { not: "ADMIN" } },
    select: { id: true },
  });
  for (const person of salesPeople) {
    await prisma.kpiAssignment.upsert({
      where: { kpiId_userId: { kpiId: calls.id, userId: person.id } },
      update: {},
      create: { kpiId: calls.id, userId: person.id, personalTarget: 100 },
    });
  }
  const salesEmployeeForMeetings = await prisma.user.findUniqueOrThrow({
    where: { email: "sales.employee@example.com" },
    select: { id: true },
  });
  await prisma.kpiAssignment.upsert({
    where: { kpiId_userId: { kpiId: meetings.id, userId: salesEmployeeForMeetings.id } },
    update: {},
    create: { kpiId: meetings.id, userId: salesEmployeeForMeetings.id, personalTarget: 20 },
  });

  const salesEmployee = await prisma.user.findUniqueOrThrow({
    where: { email: "sales.employee@example.com" },
    select: { id: true },
  });
  const november = getCycleBounds("2026-11", "Asia/Kolkata");
  await prisma.kpiScore.upsert({
    where: { kpiId_userId_cycleKey: { kpiId: calls.id, userId: salesEmployee.id, cycleKey: "2026-11" } },
    update: { note: null },
    create: {
      kpiId: calls.id,
      userId: salesEmployee.id,
      departmentId: sales.id,
      cycleKey: "2026-11",
      cycleStart: november.cycleStart,
      cycleEnd: november.cycleEnd,
      value: 80,
      targetAtTime: 100,
      thresholdAtTime: 80,
      directionAtTime: "HIGHER_IS_BETTER",
      achievementPct: 80,
      status: "AT_RISK",
    },
  });
  const meetingsScore = await prisma.kpiScore.upsert({
    where: { kpiId_userId_cycleKey: { kpiId: meetings.id, userId: salesEmployee.id, cycleKey: "2026-11" } },
    update: { note: null, value: 12, achievementPct: 60, status: "CRITICAL" },
    create: {
      kpiId: meetings.id,
      userId: salesEmployee.id,
      departmentId: sales.id,
      cycleKey: "2026-11",
      cycleStart: november.cycleStart,
      cycleEnd: november.cycleEnd,
      value: 12,
      targetAtTime: 20,
      thresholdAtTime: 80,
      directionAtTime: "HIGHER_IS_BETTER",
      achievementPct: 60,
      status: "CRITICAL",
    },
  });
  const existingOldReason = await prisma.auditLog.findFirst({
    where: {
      action: "SCORE_CORRECTED",
      entityType: "KpiScore",
      entityId: meetingsScore.id,
      reason: "Recounted the November meetings",
    },
    select: { id: true },
  });
  if (!existingOldReason) {
    await prisma.auditLog.create({
      data: {
        action: "SCORE_CORRECTED",
        entityType: "KpiScore",
        entityId: meetingsScore.id,
        reason: "Recounted the November meetings",
        before: { value: 10, status: "CRITICAL" },
        after: { value: 12, status: "CRITICAL" },
      },
    });
  }

  for (const courseCode of ["CS-101", "CS-108"]) {
    const courseId = courseIds.get(courseCode);
    if (!courseId) {
      continue;
    }
    await prisma.kpiCourseMapping.upsert({
      where: { kpiId_courseId: { kpiId: calls.id, courseId } },
      update: {},
      create: { kpiId: calls.id, courseId },
    });
  }

  void admin;
  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);
  await prisma.user.updateMany({
    where: { email: { not: "sales.pending@example.com" } },
    data: { passwordHash, welcomeSentAt: new Date() },
  });
}

async function upsertDepartment(name: string) {
  return prisma.department.upsert({
    where: { name },
    update: {},
    create: { name },
  });
}

async function upsertUser(input: {
  email: string;
  name: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  departmentId?: string;
  managerId?: string;
  jobTitle?: string;
  employeeCode: string;
  status?: "ACTIVE" | "INACTIVE";
}) {
  return prisma.user.upsert({
    where: { email: input.email },
    update: {},
    create: {
      email: input.email,
      name: input.name,
      role: input.role,
      status: input.status ?? "ACTIVE",
      departmentId: input.departmentId ?? null,
      managerId: input.managerId ?? null,
      jobTitle: input.jobTitle ?? null,
      employeeCode: input.employeeCode,
      deactivatedAt: input.status === "INACTIVE" ? new Date() : null,
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
