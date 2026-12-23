import { redirect } from "next/navigation";

import { ReportsBrowser } from "@/components/admin/reports-browser";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";
import { buildReport, reportTypes } from "@/server/services/report.service";

export const instant = false;

export default async function ReportsPage({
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
  const raw = await searchParams;
  const type = first(raw.type) || "training-completion";
  const view = parseListView(first(raw.view)) ?? "table";
  const filters = {
    from: first(raw.from) ? new Date(first(raw.from)) : undefined,
    to: first(raw.to) ? new Date(first(raw.to)) : undefined,
    departmentId: first(raw.departmentId) || undefined,
    managerId: first(raw.managerId) || undefined,
    includeInactive: first(raw.includeInactive) === "true",
  };
  const [report, departments, managers] = await Promise.all([
    buildReport(actor, type, filters),
    prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { role: "MANAGER", status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const query = new URLSearchParams();
  query.set("type", type);
  if (filters.from) query.set("from", first(raw.from));
  if (filters.to) query.set("to", first(raw.to));
  if (filters.departmentId) query.set("departmentId", filters.departmentId);
  if (filters.managerId) query.set("managerId", filters.managerId);
  if (filters.includeInactive) query.set("includeInactive", "true");
  const exportQuery = query.toString().replace(/^type=[^&]*&?/, "");

  return (
    <section className={uiTokens.page}>
      <PageHeader title="Reports" />
      <form className="grid gap-3 md:grid-cols-3" method="get">
        <input type="hidden" name="view" value={view} />
        <label className="text-sm">
          Report
          <NativeSelect className="mt-1" name="type" defaultValue={type}>
            {reportTypes.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm">
          From
          <Input className="mt-1" type="date" name="from" defaultValue={first(raw.from)} />
        </label>
        <label className="text-sm">
          To
          <Input className="mt-1" type="date" name="to" defaultValue={first(raw.to)} />
        </label>
        <label className="text-sm">
          Department
          <NativeSelect className="mt-1" name="departmentId" defaultValue={filters.departmentId ?? ""}>
            <option value="">All</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm">
          Manager
          <NativeSelect className="mt-1" name="managerId" defaultValue={filters.managerId ?? ""}>
            <option value="">All</option>
            {managers.map((manager) => (
              <option key={manager.id} value={manager.id}>{manager.name}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input type="checkbox" name="includeInactive" value="true" defaultChecked={filters.includeInactive} />
          Include inactive
        </label>
        <Button type="submit" variant="primary">Apply filters</Button>
      </form>
      <p className="flex gap-3 text-sm">
        <a className={uiTokens.link} href={`/api/reports/${type}?format=csv${exportQuery ? `&${exportQuery}` : ""}`}>Download CSV</a>
        <a className={uiTokens.link} href={`/api/reports/${type}?format=xlsx${exportQuery ? `&${exportQuery}` : ""}`}>Download Excel</a>
      </p>
      <ReportsBrowser
        view={view}
        headers={report.headers}
        rows={report.rows.map((row, index) => ({
          id: String(index),
          cells: row.map((cell) => String(cell ?? "—")),
        }))}
      />
    </section>
  );
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
