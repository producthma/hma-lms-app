import type { Actor } from "@/server/auth/actor";
import { testEmailMessage, formatMailTime } from "@/server/lib/emailTemplates/testEmail";
import { AppError } from "@/server/lib/errors";
import { createTestMailer, sanitizeMailError } from "@/server/lib/mailer";
import { prisma } from "@/server/lib/db";
import { getTimezone } from "@/server/lib/settings";
import { assertAdmin } from "@/server/policies/access";

export const TEST_EMAIL_ACTION = "EMAIL_TEST";
export const TEST_EMAIL_LIMIT = 5;
export const TEST_EMAIL_WINDOW_MS = 60 * 60 * 1000;

export type TestEmailResult = {
  sent: true;
  recipient: string;
  environment: string;
  from: string;
  sentAt: string;
};

export async function sendTestEmail(
  actor: Actor,
  input: { to: string },
  now = new Date(),
): Promise<TestEmailResult> {
  assertAdmin(actor);

  const recipient = input.to.trim().toLowerCase();
  const since = new Date(now.getTime() - TEST_EMAIL_WINDOW_MS);
  const recent = await prisma.auditLog.count({
    where: {
      actorId: actor.id,
      action: TEST_EMAIL_ACTION,
      createdAt: { gte: since },
    },
  });
  if (recent >= TEST_EMAIL_LIMIT) {
    throw new AppError("RATE_LIMITED", "Too many test emails. Try again later.");
  }

  const environment = process.env.APP_ENV?.trim() || "local";
  const from = process.env.SMTP_FROM?.trim() || "(not set)";
  const timeZone = await getTimezone();
  const sentAt = formatMailTime(now, timeZone);
  const message = testEmailMessage({ environment, from, sentAt });

  let errorText: string | null = null;
  try {
    await createTestMailer().send({ to: recipient, ...message });
  } catch (error) {
    errorText = sanitizeMailError(error);
  }

  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: TEST_EMAIL_ACTION,
      entityType: "Email",
      entityId: recipient,
      after: {
        recipient,
        result: errorText ? "failed" : "sent",
        error: errorText,
      },
    },
  });

  if (errorText) {
    throw new AppError("BUSINESS_RULE", errorText);
  }

  return { sent: true, recipient, environment, from, sentAt };
}
