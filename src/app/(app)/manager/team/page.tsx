import { redirect } from "next/navigation";

import { TeamBrowser } from "@/components/manager/team-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";

export const instant = false;

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "table";
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", ...(actor.role === "ADMIN" ? {} : { managerId: actor.id }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Team" />
      <TeamBrowser users={users} view={view} />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
