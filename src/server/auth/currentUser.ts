import { getServerSession } from "next-auth";
import { connection } from "next/server";

import type { Actor } from "@/server/auth/actor";
import { authOptions } from "@/server/auth/options";
import { AppError } from "@/server/lib/errors";

export async function getCurrentActor(): Promise<Actor | null> {
  await connection();
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return null;
    }
    return {
      id: session.user.id,
      role: session.user.role,
      departmentId: session.user.departmentId,
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) {
    throw new AppError("UNAUTHENTICATED", "Sign in required");
  }
  return actor;
}
