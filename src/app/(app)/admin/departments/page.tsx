import { redirect } from "next/navigation";

import { DepartmentCreateForm, DepartmentEditor } from "@/components/admin/department-forms";
import { DepartmentsBrowser } from "@/components/admin/departments-browser";
import { SyncOverwriteBanner } from "@/components/admin/sync-overwrite-banner";
import { PageHeader } from "@/components/shared/page-header";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listDepartments } from "@/server/services/department.service";
import { listOrgPickers } from "@/server/services/user.service";

export const instant = false;

export default async function DepartmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "table";
  const [departments, pickers] = await Promise.all([
    listDepartments(actor),
    listOrgPickers(actor),
  ]);
  const heads = pickers.managers
    .filter((manager) => manager.role === "MANAGER")
    .map((manager) => ({
      id: manager.id,
      name: manager.name,
      departmentId: manager.departmentId,
    }));

  return (
    <section className={uiTokens.page}>
      <PageHeader title="Departments" description={await syncedAtDescription()} />
      <SyncOverwriteBanner subject="Departments" />
      <DepartmentCreateForm />
      <div className="space-y-3">
        {departments.map((department) => (
          <DepartmentEditor
            key={department.id}
            department={{
              id: department.id,
              name: department.name,
              status: department.status,
              headId: department.head?.id ?? null,
            }}
            heads={heads}
          />
        ))}
      </div>
      <DepartmentsBrowser
        view={view}
        departments={departments.map((department) => ({
          id: department.id,
          name: department.name,
          headName: department.head?.name ?? "—",
          headEmail: department.head?.email ?? "—",
          status: department.status,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
