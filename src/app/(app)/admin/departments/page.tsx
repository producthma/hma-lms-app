import { redirect } from "next/navigation";

import { DepartmentsBrowser } from "@/components/admin/departments-browser";
import { PageHeader } from "@/components/shared/page-header";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listDepartments } from "@/server/services/department.service";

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
  const departments = await listDepartments(actor);

  return (
    <section className={uiTokens.page}>
      <PageHeader title="Departments" description={await syncedAtDescription()} />
      <p className={`${uiTokens.card} text-sm`}>
        Departments are managed in the Google Sheet.
      </p>
      <DepartmentsBrowser
        view={view}
        departments={departments.map((department) => ({
          id: department.id,
          name: department.name,
          headName: department.head?.name ?? "—",
          headEmail: department.head?.email ?? "—",
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
