import ExcelJS from "exceljs";
import { unparse } from "papaparse";

import type { Actor } from "@/server/auth/actor";
import { AppError } from "@/server/lib/errors";
import { prisma } from "@/server/lib/db";
import { assertAdmin } from "@/server/policies/access";

export const reportTypes = [
  "training-completion",
  "kpi-health",
  "course-performance",
  "overdue-failed",
  "impact",
  "library-usage",
] as const;

export type ReportType = (typeof reportTypes)[number];

export type ReportFilters = {
  from?: Date;
  to?: Date;
  departmentId?: string;
  managerId?: string;
  includeInactive?: boolean;
};

export async function buildReport(actor: Actor, type: string, filters: ReportFilters) {
  assertAdmin(actor);
  if (!reportTypes.includes(type as ReportType)) {
    throw new AppError("NOT_FOUND", "Unknown report");
  }
  const users = await prisma.user.findMany({
    where: {
      ...(filters.includeInactive ? {} : { status: "ACTIVE" }),
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.managerId ? { managerId: filters.managerId } : {}),
    },
    select: { id: true, name: true, department: { select: { name: true } } },
  });
  const userIds = users.map((user) => user.id);
  if (type === "training-completion") {
    const rows = await prisma.assignment.findMany({
      where: { userId: { in: userIds }, createdAt: range(filters) },
      include: { user: { select: { name: true } }, course: { select: { title: true } } },
    });
    return table(["employee", "course", "status", "completedAt"], rows.map((row) => [row.user.name, row.course.title, row.status, row.completedAt?.toISOString() ?? ""]));
  }
  if (type === "kpi-health") {
    const scores = await prisma.kpiScore.findMany({
      where: { userId: { in: userIds } },
      orderBy: { cycleStart: "desc" },
      include: { user: { select: { name: true } }, kpi: { select: { name: true } } },
    });
    const seen = new Set<string>();
    const latest = scores.filter((score) => {
      const key = `${score.userId}:${score.kpiId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return table(["employee", "kpi", "cycle", "achievementPct", "status"], latest.map((score) => [score.user.name, score.kpi.name, score.cycleKey, String(score.achievementPct), score.status]));
  }
  if (type === "course-performance") {
    const rows = await prisma.assignment.groupBy({
      by: ["courseId", "status"],
      where: { userId: { in: userIds } },
      _count: { _all: true },
    });
    const courses = await prisma.course.findMany({ where: { id: { in: rows.map((row) => row.courseId) } }, select: { id: true, title: true } });
    return table(["course", "status", "count"], rows.map((row) => [courses.find((course) => course.id === row.courseId)?.title ?? row.courseId, row.status, String(row._count._all)]));
  }
  if (type === "overdue-failed") {
    const now = new Date();
    const rows = await prisma.assignment.findMany({
      where: {
        userId: { in: userIds },
        OR: [
          { status: "FAILED" },
          { status: { in: ["ASSIGNED", "IN_PROGRESS"] }, deadline: { lt: now } },
        ],
      },
      include: { user: { select: { name: true } }, course: { select: { title: true } } },
    });
    return table(["employee", "course", "status", "deadline"], rows.map((row) => [row.user.name, row.course.title, row.status, row.deadline?.toISOString() ?? ""]));
  }
  if (type === "impact") {
    const rows = await prisma.impactRecord.findMany({
      where: { userId: { in: userIds }, completedAt: range(filters) },
      include: { kpi: { select: { name: true } }, assignment: { include: { course: { select: { title: true } }, user: { select: { name: true } } } } },
    });
    return table(["employee", "kpi", "course", "baseline", "after1", "after2"], rows.map((row) => [
      row.assignment.user.name,
      row.kpi.name,
      row.assignment.course.title,
      String(row.baselineAchievementPct),
      row.after1AchievementPct == null ? "" : String(row.after1AchievementPct),
      row.after2AchievementPct == null ? "" : String(row.after2AchievementPct),
    ]));
  }
  const progress = await prisma.contentProgress.groupBy({
    by: ["contentId"],
    where: { assignment: { userId: { in: userIds } }, viewedAt: range(filters) },
    _count: { _all: true },
  });
  const contents = await prisma.courseContent.findMany({
    where: { id: { in: progress.map((row) => row.contentId) } },
    select: { id: true, title: true, course: { select: { title: true } } },
  });
  return table(["course", "item", "views"], progress.map((row) => {
    const content = contents.find((item) => item.id === row.contentId);
    return [content?.course.title ?? "", content?.title ?? row.contentId, String(row._count._all)];
  }));
}

export function toCsv(report: { headers: string[]; rows: string[][] }): string {
  return unparse({ fields: report.headers, data: report.rows });
}

export async function toXlsx(report: { headers: string[]; rows: string[][] }): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Report");
  sheet.addRow(report.headers);
  for (const row of report.rows) {
    sheet.addRow(row);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function table(headers: string[], rows: string[][]) {
  return { headers, rows };
}

function range(filters: ReportFilters) {
  if (!filters.from && !filters.to) {
    return undefined;
  }
  return { gte: filters.from, lte: filters.to };
}

