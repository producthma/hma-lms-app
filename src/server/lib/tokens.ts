import { createHash, randomBytes } from "node:crypto";

import type { UserStatus } from "@prisma/client";

export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const WELCOME_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type TokenPurpose = "RESET" | "WELCOME";

export function createRawToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function tokenRejectionReason(
  token: {
    usedAt: Date | null;
    expiresAt: Date;
    userStatus: UserStatus;
  },
  now: Date,
): "inactive" | "used" | "expired" | null {
  if (token.userStatus !== "ACTIVE") {
    return "inactive";
  }
  if (token.usedAt) {
    return "used";
  }
  if (token.expiresAt.getTime() <= now.getTime()) {
    return "expired";
  }
  return null;
}

/** Delay before the nth welcome email so sends stay within the per-minute cap. */
export function welcomeSendDelayMs(index: number, perMinute: number): number {
  if (index <= 0 || perMinute <= 0) {
    return 0;
  }
  return Math.round((index * 60_000) / perMinute);
}
