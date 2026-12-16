import bcrypt from "bcrypt";
import type { User } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { assertActiveUser, assertAdmin } from "@/server/policies/access";
import { passwordEmail } from "@/server/lib/emailTemplates/password";
import { AppError } from "@/server/lib/errors";
import { mailer } from "@/server/lib/mailer";
import { prisma } from "@/server/lib/db";
import {
  AUTH_WINDOW_MS,
  FORGOT_PASSWORD_LIMIT,
  LOGIN_LIMIT,
  RESET_PASSWORD_LIMIT,
  consumeRateLimit,
} from "@/server/lib/rateLimit";
import { getWelcomeEmailsPerMinute } from "@/server/lib/settings";
import {
  RESET_TOKEN_TTL_MS,
  WELCOME_TOKEN_TTL_MS,
  createRawToken,
  hashToken,
  tokenRejectionReason,
  welcomeSendDelayMs,
  type TokenPurpose,
} from "@/server/lib/tokens";

export const BCRYPT_COST = 12;

export type SignedInUser = Actor & { name: string; email: string };

type WelcomeCounts = { sent: number; failed: number; skipped: number };

export async function authorizeCredentials(
  emailInput: string,
  password: string,
): Promise<SignedInUser | null> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) {
    return null;
  }
  if (!consumeRateLimit(`login:${email}`, LOGIN_LIMIT, AUTH_WINDOW_MS)) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many sign-in attempts. Try again later.",
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE" || !user.passwordHash) {
    return null;
  }
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    return null;
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
  };
}

export async function loadActiveSessionUser(userId: string): Promise<{
  id: string;
  name: string;
  email: string;
  role: SignedInUser["role"];
  departmentId: string | null;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      departmentId: true,
      status: true,
    },
  });
  assertActiveUser(user);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
  };
}

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  if (
    !consumeRateLimit(`forgot:${email}`, FORGOT_PASSWORD_LIMIT, AUTH_WINDOW_MS)
  ) {
    throw new AppError("RATE_LIMITED", "Too many requests. Try again later.");
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") {
    return;
  }
  await issueTokenAndEmail(user, "RESET");
}

export async function resetPassword(
  rawToken: string,
  password: string,
  now = new Date(),
): Promise<void> {
  if (!consumeRateLimit("reset", RESET_PASSWORD_LIMIT, AUTH_WINDOW_MS)) {
    throw new AppError("RATE_LIMITED", "Too many requests. Try again later.");
  }

  const token = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { select: { status: true } } },
  });
  const reason = token
    ? tokenRejectionReason(
        {
          usedAt: token.usedAt,
          expiresAt: token.expiresAt,
          userStatus: token.user.status,
        },
        now,
      )
    : "expired";
  if (!token || reason) {
    if (reason === "inactive") {
      throw new AppError("UNAUTHENTICATED", "This account is inactive");
    }
    throw new AppError("BUSINESS_RULE", "This link is invalid or has expired.");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: token.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: token.id },
      data: { usedAt: now },
    }),
  ]);
}

export async function changePassword(
  actor: Actor,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { passwordHash: true, status: true },
  });
  assertActiveUser(user);
  if (!user?.passwordHash) {
    throw new AppError("BUSINESS_RULE", "Set a password from your welcome link first.");
  }
  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError("BUSINESS_RULE", "Current password is incorrect.");
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await prisma.user.update({
    where: { id: actor.id },
    data: { passwordHash },
  });
}

export async function sendWelcomeEmails(
  actor: Actor,
  userIds?: string[],
): Promise<WelcomeCounts> {
  assertAdmin(actor);

  const pending = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      passwordHash: null,
      welcomeSentAt: null,
      ...(userIds ? { id: { in: userIds } } : {}),
    },
    orderBy: { email: "asc" },
  });
  const skipped = userIds ? Math.max(0, userIds.length - pending.length) : 0;
  const perMinute = await getWelcomeEmailsPerMinute();
  let sent = 0;
  let failed = 0;

  for (const [index, user] of pending.entries()) {
    const delay = welcomeSendDelayMs(index, perMinute);
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    try {
      await issueTokenAndEmail(user, "WELCOME");
      await prisma.user.update({
        where: { id: user.id },
        data: { welcomeSentAt: new Date() },
      });
      sent += 1;
    } catch (error) {
      console.error(error);
      failed += 1;
    }
  }

  return { sent, failed, skipped };
}

export async function resendWelcome(actor: Actor, userId: string): Promise<void> {
  assertAdmin(actor);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError("NOT_FOUND", "User not found");
  }
  if (user.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Only active users can receive a welcome email.");
  }
  if (user.passwordHash) {
    throw new AppError("BUSINESS_RULE", "This user already has a password.");
  }

  await issueTokenAndEmail(user, "WELCOME");
  await prisma.user.update({
    where: { id: user.id },
    data: { welcomeSentAt: new Date() },
  });
}

async function issueTokenAndEmail(user: User, purpose: TokenPurpose): Promise<void> {
  const raw = createRawToken();
  const expiresAt = new Date(
    Date.now() + (purpose === "WELCOME" ? WELCOME_TOKEN_TTL_MS : RESET_TOKEN_TTL_MS),
  );
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(raw),
        purpose,
        expiresAt,
      },
    });
  });

  const base = appBaseUrl();
  const link = `${base}/reset-password?token=${encodeURIComponent(raw)}`;
  const message = passwordEmail({ name: user.name, link, purpose });
  await mailer.send({ to: user.email, ...message });
}

function appBaseUrl(): string {
  const url = process.env.APP_BASE_URL;
  if (!url) {
    throw new AppError("INTERNAL", "APP_BASE_URL is not configured");
  }
  return url.replace(/\/$/, "");
}
