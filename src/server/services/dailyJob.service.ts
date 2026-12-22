import { prisma } from "@/server/lib/db";
import { isNewlyOverdue, reminderDedupeKey, reminderKind } from "@/server/lib/notificationRules";
import { deliverEmail, notify } from "@/server/services/notification.service";

export async function runDailyJob(now = new Date()) {
  const assignments = await prisma.assignment.findMany({
    where: {
      deadline: { not: null },
      status: { in: ["ASSIGNED", "IN_PROGRESS", "PENDING_REVIEW"] },
      user: { status: "ACTIVE" },
    },
    include: {
      user: { select: { id: true, name: true, managerId: true } },
      course: { select: { title: true } },
    },
  });
  let reminders = 0;
  let overdue = 0;
  for (const assignment of assignments) {
    if (!assignment.deadline) {
      continue;
    }
    const kind = reminderKind({ deadline: assignment.deadline, status: assignment.status, now });
    if (kind) {
      const id = await notify({
        userId: assignment.userId,
        type: kind,
        title: kind === "DEADLINE_REMINDER_7D" ? "Training due in 7 days" : "Training due tomorrow",
        body: `${assignment.course.title} is due on ${assignment.deadline.toISOString().slice(0, 10)}.`,
        link: `/training/${assignment.id}`,
        dedupeKey: reminderDedupeKey(kind, assignment.id, assignment.deadline),
      });
      if (id) {
        reminders += 1;
      }
    }
    if (isNewlyOverdue({ deadline: assignment.deadline, status: assignment.status, now })) {
      const employeeNotice = await notify({
        userId: assignment.userId,
        type: "ASSIGNMENT_OVERDUE",
        title: "Training overdue",
        body: `${assignment.course.title} is overdue.`,
        link: `/training/${assignment.id}`,
        dedupeKey: `OVERDUE:${assignment.id}`,
      });
      if (employeeNotice) {
        overdue += 1;
      }
      if (assignment.user.managerId) {
        await notify({
          userId: assignment.user.managerId,
          type: "ASSIGNMENT_OVERDUE",
          title: "Team training overdue",
          body: `${assignment.user.name} has overdue training: ${assignment.course.title}.`,
          link: "/manager/assignments",
          dedupeKey: `OVERDUE_MANAGER:${assignment.id}`,
        });
      }
    }
  }
  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const tokens = await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
  return { reminders, overdue, tokensDeleted: tokens.count };
}

export async function deliverQueued(ids: Array<string | null>) {
  for (const id of ids) {
    if (id) {
      await deliverEmail(id);
    }
  }
}
