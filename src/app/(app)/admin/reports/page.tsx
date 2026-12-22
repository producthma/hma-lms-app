import { redirect } from "next/navigation";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <form className="grid gap-3 md:grid-cols-3" method="get">
        <label className="text-sm">
          Report
          <select className="mt-1 w-full rounded-md border px-2 py-1" name="type" defaultValue={type}>
            {reportTypes.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          From
          <input className="mt-1 w-full rounded-md border px-2 py-1" type="date" name="from" defaultValue={first(raw.from)} />
        </label>
        <label className="text-sm">
          To
          <input className="mt-1 w-full rounded-md border px-2 py-1" type="date" name="to" defaultValue={first(raw.to)} />
        </label>
        <label className="text-sm">
          Department
          <select className="mt-1 w-full rounded-md border px-2 py-1" name="departmentId" defaultValue={filters.departmentId ?? ""}>
            <option value="">All</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Manager
          <select className="mt-1 w-full rounded-md border px-2 py-1" name="managerId" defaultValue={filters.managerId ?? ""}>
            <option value="">All</option>
            {managers.map((manager) => (
              <option key={manager.id} value={manager.id}>{manager.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input type="checkbox" name="includeInactive" value="true" defaultChecked={filters.includeInactive} />
          Include inactive
        </label>
        <button className="rounded-md border px-3 py-1 text-sm" type="submit">Apply filters</button>
      </form>
      <p className="flex gap-3 text-sm">
        <a className="underline" href={`/api/reports/${type}?format=csv${exportQuery ? `&${exportQuery}` : ""}`}>Download CSV</a>
        <a className="underline" href={`/api/reports/${type}?format=xlsx${exportQuery ? `&${exportQuery}` : ""}`}>Download Excel</a>
      </p>
      <Table>
        <caption className="sr-only">Report preview</caption>
        <TableHeader>
          <TableRow>
            {report.headers.map((header) => (
              <TableHead key={header}>{header}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {report.rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={report.headers.length}>No rows for these filters.</TableCell>
            </TableRow>
          ) : (
            report.rows.map((row, index) => (
              <TableRow key={index}>
                {row.map((cell, cellIndex) => (
                  <TableCell key={cellIndex}>{cell}</TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </section>
  );
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
