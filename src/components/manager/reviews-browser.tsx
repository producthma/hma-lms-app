"use client";

import Link from "next/link";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type ReviewRow = {
  id: string;
  employeeName: string;
  courseTitle: string;
  submittedAt: string;
};

export function ReviewsBrowser({
  rows,
  view,
  reviewBasePath = "/manager/reviews",
}: {
  rows: ReviewRow[];
  view: ListView;
  reviewBasePath?: string;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Waiting submissions" listId="reviews" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Reviews"
          rows={rows}
          emptyTitle="No submissions are waiting."
          columns={[
            {
              key: "employee",
              header: "Employee",
              cell: (row) => (
                <Link className={uiTokens.link} href={`${reviewBasePath}/${row.id}`}>{row.employeeName}</Link>
              ),
            },
            { key: "course", header: "Course", cell: (row) => row.courseTitle },
            { key: "submitted", header: "Submitted", cell: (row) => row.submittedAt },
          ]}
        />
      ) : rows.length === 0 ? (
        <DataTable caption="Reviews" rows={[]} emptyTitle="No submissions are waiting." columns={[]} />
      ) : (
        <CardGrid>
          {rows.map((row) => (
            <Card key={row.id}>
              <CardTitle>
                <Link className={uiTokens.link} href={`${reviewBasePath}/${row.id}`}>
                  {row.employeeName}
                </Link>
              </CardTitle>
              <p className="text-sm">{row.courseTitle}</p>
              <p className="text-sm text-muted-foreground tabular-nums">{row.submittedAt}</p>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
