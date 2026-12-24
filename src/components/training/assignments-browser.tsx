"use client";

import { useMemo, useState } from "react";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { NativeSelect } from "@/components/shared/native-select";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SourceBadge } from "@/components/shared/source-badge";
import { StatusBadge, statusLabel } from "@/components/shared/status-badge";
import { AssignmentActions } from "@/components/training/assignment-actions";
import { Label } from "@/components/ui/label";
import type { ListView } from "@/lib/ui-tokens";

export type AssignmentListRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  courseTitle: string;
  source: string;
  kpiId: string | null;
  kpiName: string | null;
  status: string;
  progressPct: number;
  deadline: string | null;
  mandatory: boolean;
  isOverdue: boolean;
  isLate: boolean;
  previouslyCompletedAt: string | null;
};

export function AssignmentsBrowser({
  rows,
  view,
  courses,
  title = "Team assignments",
}: {
  rows: AssignmentListRow[];
  view: ListView;
  courses: { id: string; title: string }[];
  title?: string;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const [status, setStatus] = useState("");
  const [kpiId, setKpiId] = useState("");

  const employees = useMemo(
    () => unique(rows.map((row) => ({ id: row.employeeId, name: row.employeeName }))),
    [rows],
  );
  const kpis = useMemo(
    () => unique(rows.flatMap((row) => (row.kpiId && row.kpiName ? [{ id: row.kpiId, name: row.kpiName }] : []))),
    [rows],
  );
  const statuses = useMemo(() => [...new Set(rows.map((row) => row.status))].sort(), [rows]);

  const filtered = rows.filter((row) => {
    if (employeeId && row.employeeId !== employeeId) return false;
    if (status && row.status !== status) return false;
    if (kpiId && row.kpiId !== kpiId) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="filter-employee">Employee</Label>
          <NativeSelect
            id="filter-employee"
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
          >
            <option value="">All employees</option>
            {employees.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="filter-status">Status</Label>
          <NativeSelect
            id="filter-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((item) => (
              <option key={item} value={item}>{statusLabel(item)}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="filter-kpi">KPI</Label>
          <NativeSelect
            id="filter-kpi"
            value={kpiId}
            onChange={(event) => setKpiId(event.target.value)}
          >
            <option value="">All KPIs</option>
            {kpis.map((kpi) => (
              <option key={kpi.id} value={kpi.id}>{kpi.name}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <ListToolbar title={title} listId="assignments" view={view} />
      {view === "table" ? (
        <DataTable
          caption={title}
          rows={filtered}
          emptyTitle="No assignments match these filters."
          emptyDescription="Assign training or clear a filter."
          columns={[
            { key: "employee", header: "Employee", cell: (row) => row.employeeName },
            {
              key: "course",
              header: "Course",
              cell: (row) => (
                <span>
                  {row.courseTitle}
                  {row.previouslyCompletedAt ? (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Previously completed on {row.previouslyCompletedAt}
                    </span>
                  ) : null}
                </span>
              ),
            },
            { key: "source", header: "Source", cell: (row) => <SourceBadge source={row.source} /> },
            { key: "kpi", header: "KPI", cell: (row) => row.kpiName ?? "—" },
            {
              key: "status",
              header: "Status",
              cell: (row) => (
                <span className="flex flex-wrap gap-1">
                  <StatusBadge status={row.status} />
                  {row.isOverdue ? <StatusBadge status="OVERDUE" /> : null}
                  {row.isLate ? <StatusBadge status="LATE" /> : null}
                </span>
              ),
            },
            {
              key: "progress",
              header: "Progress",
              cell: (row) => <ProgressBar value={row.progressPct} label={`${row.courseTitle} progress`} />,
            },
            { key: "due", header: "Due date", cell: (row) => row.deadline ?? "—" },
            {
              key: "manage",
              header: "Manage",
              cell: (row) => (
                <AssignmentActions
                  assignmentId={row.id}
                  status={row.status}
                  courses={courses}
                  deadline={row.deadline}
                  mandatory={row.mandatory}
                  employeeName={row.employeeName}
                  courseTitle={row.courseTitle}
                />
              ),
            },
          ]}
        />
      ) : filtered.length === 0 ? (
        <DataTable
          caption={title}
          rows={[]}
          emptyTitle="No assignments match these filters."
          emptyDescription="Assign training or clear a filter."
          columns={[]}
        />
      ) : (
        <CardGrid>
          {filtered.map((row) => (
            <Card key={row.id}>
              <CardTitle>{row.courseTitle}</CardTitle>
              <p className="text-sm text-muted-foreground">{row.employeeName}</p>
              <div className="flex flex-wrap gap-1">
                <SourceBadge source={row.source} />
                <StatusBadge status={row.status} />
                {row.isOverdue ? <StatusBadge status="OVERDUE" /> : null}
                {row.isLate ? <StatusBadge status="LATE" /> : null}
              </div>
              <p className="text-sm">KPI {row.kpiName ?? "—"}</p>
              <ProgressBar value={row.progressPct} label={`${row.courseTitle} progress`} />
              <p className="text-sm tabular-nums">Due {row.deadline ?? "—"}</p>
              {row.previouslyCompletedAt ? (
                <p className="text-xs text-muted-foreground">Previously completed on {row.previouslyCompletedAt}</p>
              ) : null}
              <AssignmentActions
                assignmentId={row.id}
                status={row.status}
                courses={courses}
                deadline={row.deadline}
                mandatory={row.mandatory}
                employeeName={row.employeeName}
                courseTitle={row.courseTitle}
              />
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

function unique(items: { id: string; name: string }[]) {
  const seen = new Map<string, string>();
  for (const item of items) {
    seen.set(item.id, item.name);
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}
