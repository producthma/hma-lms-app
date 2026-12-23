import { notFound, redirect } from "next/navigation";

import { EmployeeDashboard } from "@/app/(app)/dashboard/page";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { employeeDashboard } from "@/server/services/dashboard.service";

export const instant = false;

export default async function TeamMemberPage({ params }: { params: Promise<{ userId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { userId } = await params;
  const data = await load(actor, userId);
  if (!data) {
    notFound();
  }
  return <EmployeeDashboard data={data} backHref="/manager/team" backLabel="Back to team" />;
}

async function load(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, userId: string) {
  try {
    return await employeeDashboard(actor, userId);
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      return null;
    }
    throw error;
  }
}
