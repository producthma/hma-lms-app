import bcrypt from "bcrypt";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/server/lib/errors";
import { resetRateLimits } from "@/server/lib/rateLimit";

vi.mock("@/server/lib/mailer", () => ({
  mailer: { send: vi.fn() },
}));

vi.mock("@/server/lib/settings", () => ({
  getWelcomeEmailsPerMinute: vi.fn().mockResolvedValue(20),
}));

vi.mock("@/server/lib/db", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    passwordResetToken: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(async (input: unknown) => {
      const { prisma } = await import("@/server/lib/db");
      if (typeof input === "function") {
        return input(prisma);
      }
      return input;
    }),
  },
}));

import { prisma } from "@/server/lib/db";
import { mailer } from "@/server/lib/mailer";
import {
  authorizeCredentials,
  loadActiveSessionUser,
  requestPasswordReset,
  resendWelcome,
  resetPassword,
} from "@/server/services/auth.service";

const admin = { id: "admin", role: "ADMIN" as const, departmentId: null };

describe("credentials and welcome mail", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.mocked(mailer.send).mockReset();
    vi.mocked(prisma.user.findUnique).mockReset();
    vi.mocked(prisma.user.update).mockReset();
    vi.mocked(prisma.passwordResetToken.updateMany).mockReset();
    vi.mocked(prisma.passwordResetToken.create).mockReset();
    process.env.APP_BASE_URL = "http://localhost:3000";
  });

  it("an active user can sign in with the right password", async () => {
    const passwordHash = await bcrypt.hash("DevPassword1", 4);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "admin",
      email: "admin@example.com",
      status: "ACTIVE",
      passwordHash,
      name: "Avery Admin",
      role: "ADMIN",
      departmentId: null,
    } as never);

    await expect(
      authorizeCredentials("Admin@Example.com", "DevPassword1"),
    ).resolves.toMatchObject({
      id: "admin",
      email: "admin@example.com",
      role: "ADMIN",
    });
  });

  it("inactive user is rejected immediately at login", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "former",
      email: "former@example.com",
      status: "INACTIVE",
      passwordHash: "hash",
      name: "Former",
      role: "EMPLOYEE",
      departmentId: "sales",
    } as never);

    await expect(
      authorizeCredentials("former@example.com", "DevPassword1"),
    ).resolves.toBeNull();
  });

  it("inactive user is rejected immediately when the session is read", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "former",
      status: "INACTIVE",
      name: "Former",
      email: "former@example.com",
      role: "EMPLOYEE",
      departmentId: "sales",
    } as never);

    await expect(loadActiveSessionUser("former")).rejects.toBeInstanceOf(AppError);
  });

  it("EC-U02 forgot password still works when the welcome link was never received", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "pending",
      email: "pending@example.com",
      name: "Pending",
      status: "ACTIVE",
      passwordHash: null,
    } as never);

    await requestPasswordReset("pending@example.com");

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "pending@example.com",
        text: expect.stringContaining("http://localhost:3000/reset-password?token="),
      }),
    );
    expect(prisma.passwordResetToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ purpose: "RESET", userId: "pending" }),
      }),
    );
  });

  it("EC-U02 resend welcome email sends immediately for a user with no password", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "pending",
      email: "pending@example.com",
      name: "Pending",
      status: "ACTIVE",
      passwordHash: null,
    } as never);

    await resendWelcome(admin, "pending");

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "pending@example.com",
        text: expect.stringContaining("http://localhost:3000/reset-password?token="),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pending" },
        data: expect.objectContaining({ welcomeSentAt: expect.any(Date) }),
      }),
    );
  });

  it("reset password stores a hash and consumes the token", async () => {
    vi.mocked(prisma.passwordResetToken.findUnique).mockResolvedValue({
      id: "token",
      userId: "pending",
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { status: "ACTIVE" },
    } as never);
    vi.mocked(prisma.user.update).mockResolvedValue({} as never);
    vi.mocked(prisma.passwordResetToken.update).mockResolvedValue({} as never);

    await resetPassword("raw-token", "DevPassword1");

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pending" },
        data: expect.objectContaining({ passwordHash: expect.any(String) }),
      }),
    );
    expect(prisma.passwordResetToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "token" },
        data: expect.objectContaining({ usedAt: expect.any(Date) }),
      }),
    );
  });

  it("EC-U02 an expired reset link is rejected", async () => {
    vi.mocked(prisma.passwordResetToken.findUnique).mockResolvedValue({
      id: "token",
      userId: "pending",
      usedAt: null,
      expiresAt: new Date("2020-01-01T00:00:00Z"),
      user: { status: "ACTIVE" },
    } as never);

    await expect(resetPassword("raw-token", "DevPassword1")).rejects.toMatchObject({
      code: "BUSINESS_RULE",
    });
  });

  it("unknown emails do not reveal whether an account exists", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    await expect(requestPasswordReset("missing@example.com")).resolves.toBeUndefined();
    expect(mailer.send).not.toHaveBeenCalled();
  });
});
