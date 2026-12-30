import { notFound, redirect } from "next/navigation";

import { EmployeeDashboard } from "@/app/(app)/dashboard/page";
import { PersonKpiPanel } from "@/components/kpis/person-kpi-panel";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { employeeDashboard } from "@/server/services/dashboard.service";
import { getPersonKpiBoard } from "@/server/services/personKpi.service";

export const instant = false;

export default async function TeamMemberPage({ params }: { params: Promise<{ userId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { userId } = await params;
  const loaded = await load(actor, userId);
  if (!loaded) {
    notFound();
  }
  return (
    <div className={uiTokens.page}>
      <EmployeeDashboard data={loaded.data} backHref="/manager/team" backLabel="Back to team" />
      <PersonKpiPanel
        userId={userId}
        canEdit={loaded.board.canEdit}
        kpis={loaded.board.kpis}
        availableKpis={loaded.board.availableKpis}
      />
    </div>
  );
}

async function load(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, userId: string) {
  try {
    const [data, board] = await Promise.all([employeeDashboard(actor, userId), getPersonKpiBoard(actor, userId)]);
    return { data, board };
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      return null;
    }
    throw error;
  }
}
