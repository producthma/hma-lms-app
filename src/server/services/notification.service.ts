import type { NotificationType, Prisma } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { mailer } from "@/server/lib/mailer";
import { shouldEmail, type NoticeType } from "@/server/lib/notificationRules";

export type NoticeInput = {
  userId: string;
  type: NoticeType;
  title: string;
  body: string;
  link?: string | null;
  dedupeKey?: string | null;
  mandatory?: boolean;
};

type Writer = Prisma.TransactionClient | typeof prisma;

export async function notify(input: NoticeInput, writer: Writer = prisma): Promise<string | null> {
  try {
    const row = await writer.notification.create({
      data: {
        userId: input.userId,
        type: input.type as NotificationType,
        title: input.title,
        body: input.body,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
      },
    });
    if (writer === prisma) {
      await deliverEmail(row.id, input.mandatory);
    }
    return row.id;
  } catch (error) {
    if (isUniqueConflict(error)) {
      return null;
    }
    throw error;
  }
}

export async function deliverEmail(notificationId: string, mandatory?: boolean): Promise<void> {
  const row = await prisma.notification.findUnique({
    where: { id: notificationId },
    include: { user: { select: { email: true, emailNotifications: true, status: true } } },
  });
  if (!row || row.emailSentAt || row.user.status !== "ACTIVE") {
    return;
  }
  if (!shouldEmail({ type: row.type, emailNotifications: row.user.emailNotifications, mandatory })) {
    return;
  }
  try {
    await mailer.send({
      to: row.user.email,
      subject: row.title,
      text: row.body,
      html: `<p>${escapeHtml(row.body)}</p>`,
    });
    await prisma.notification.update({ where: { id: row.id }, data: { emailSentAt: new Date(), emailError: null } });
  } catch (error) {
    await prisma.notification.update({
      where: { id: row.id },
      data: { emailError: error instanceof Error ? error.message : "Email failed" },
    });
  }
}

export async function deliverEmails(ids: Array<string | null>, mandatory?: boolean): Promise<void> {
  for (const id of ids) {
    if (id) {
      await deliverEmail(id, mandatory);
    }
  }
}

export async function listNotifications(actor: Actor, unreadOnly: boolean) {
  const rows = await prisma.notification.findMany({
    where: { userId: actor.id, ...(unreadOnly ? { readAt: null } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt,
    createdAt: row.createdAt,
  }));
}

export async function markNotificationsRead(actor: Actor, input: { ids?: string[]; all?: boolean }) {
  await prisma.notification.updateMany({
    where: {
      userId: actor.id,
      readAt: null,
      ...(input.all ? {} : { id: { in: input.ids ?? [] } }),
    },
    data: { readAt: new Date() },
  });
  return { ok: true };
}

function isUniqueConflict(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
