import { notFound, redirect } from "next/navigation";

import { UserEditForm } from "@/components/admin/user-forms";
import { ResendWelcomeButton } from "@/components/admin/welcome-actions";
import { BackLink } from "@/components/shared/back-link";
import { Card } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getUser, listOrgPickers } from "@/server/services/user.service";
import { getPersonKpiBoard } from "@/server/services/personKpi.service";
import { PersonKpiPanel } from "@/components/kpis/person-kpi-panel";

export const instant = false;

export default async function AdminUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const { id } = await params;
  let user: Awaited<ReturnType<typeof getUser>>;
  try {
    user = await getUser(actor, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }

  const [pickers, board] = await Promise.all([listOrgPickers(actor), getPersonKpiBoard(actor, id)]);
  const assignments = user.assignmentSummary.map((row) => ({ id: row.status, status: row.status, count: row.count }));

  return (
    <section className={`${uiTokens.page} min-w-0`}>
      <BackLink href="/admin/users">Back to users</BackLink>
      <PageHeader
        title={user.name}
        actions={<StatusBadge status={user.status} />}
      />
      <UserEditForm
        userId={user.id}
        status={user.status}
        departments={pickers.departments}
        managers={pickers.managers}
        initial={{
          name: user.name,
          email: user.email,
          role: user.role,
          departmentId: user.department?.id ?? "",
          managerId: user.manager?.id ?? "",
          jobTitle: user.jobTitle ?? "",
          employeeCode: user.employeeCode ?? "",
        }}
      />
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeading>Profile</SectionHeading>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Role</dt>
              <dd>{user.role}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Department</dt>
              <dd>{user.department?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Manager</dt>
              <dd>{user.manager?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Job title</dt>
              <dd>{user.jobTitle ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Employee code</dt>
              <dd>{user.employeeCode ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge status={user.status} />
              </dd>
            </div>
          </dl>
          {!user.hasPassword ? <ResendWelcomeButton userId={user.id} /> : null}
        </Card>
        <Card>
          <SectionHeading>Assignments</SectionHeading>
          <DataTable
            caption="Assignment summary"
            rows={assignments}
            emptyTitle="No assignments yet"
            emptyDescription="Training assigned to this person appears here."
            columns={[
              { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
              { key: "count", header: "Count", cell: (row) => row.count },
            ]}
          />
        </Card>
      </div>
      {user.role === "ADMIN" ? null : (
        <PersonKpiPanel userId={user.id} canEdit={board.canEdit} kpis={board.kpis} availableKpis={board.availableKpis} />
      )}
    </section>
  );
}
