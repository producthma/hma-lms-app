"use client";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import type { ListView } from "@/lib/ui-tokens";

export type DepartmentRow = {
  id: string;
  name: string;
  headName: string;
  headEmail: string;
  status: string;
};

export function DepartmentsBrowser({
  departments,
  view,
}: {
  departments: DepartmentRow[];
  view: ListView;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Department list" listId="departments" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Departments"
          rows={departments}
          emptyTitle="No departments yet."
          columns={[
            { key: "name", header: "Name", cell: (row) => row.name },
            { key: "head", header: "Head", cell: (row) => row.headName },
            { key: "email", header: "Head email", cell: (row) => row.headEmail },
            { key: "status", header: "Status", cell: (row) => row.status },
          ]}
        />
      ) : departments.length === 0 ? (
        <DataTable caption="Departments" rows={[]} emptyTitle="No departments yet." columns={[]} />
      ) : (
        <CardGrid>
          {departments.map((department) => (
            <Card key={department.id}>
              <CardTitle>{department.name}</CardTitle>
              <p className="text-sm">{department.headName}</p>
              <p className="text-sm text-muted-foreground">{department.headEmail}</p>
              <p className="text-sm">{department.status}</p>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
