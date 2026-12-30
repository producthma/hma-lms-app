"use client";

import Link from "next/link";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type CourseListRow = {
  id: string;
  title: string;
  status: string;
  contentCount: number;
  assessmentType: string | null;
  kpis: string[];
  problem: string | null;
};

export function CoursesBrowser({
  courses,
  view,
  courseBasePath = "/admin/courses",
}: {
  courses: CourseListRow[];
  view: ListView;
  courseBasePath?: string;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Catalogue" listId="courses" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Course catalogue"
          rows={courses}
          emptyTitle="No courses match this filter."
          columns={[
            {
              key: "title",
              header: "Title",
              cell: (course) => (
                <Link className={uiTokens.link} href={`${courseBasePath}/${course.id}`}>{course.title}</Link>
              ),
            },
            { key: "status", header: "Status", cell: (course) => <StatusBadge status={course.status} /> },
            { key: "content", header: "Content", cell: (course) => course.contentCount },
            { key: "assessment", header: "Assessment", cell: (course) => course.assessmentType ?? "—" },
            { key: "kpis", header: "KPIs", cell: (course) => course.kpis.join(", ") || "—" },
            { key: "problems", header: "Problems", cell: (course) => course.problem ?? "—" },
          ]}
        />
      ) : courses.length === 0 ? (
        <DataTable caption="Course catalogue" rows={[]} emptyTitle="No courses match this filter." columns={[]} />
      ) : (
        <CardGrid>
          {courses.map((course) => (
            <Card key={course.id}>
              <CardTitle>
                <Link className={uiTokens.link} href={`${courseBasePath}/${course.id}`}>{course.title}</Link>
              </CardTitle>
              <StatusBadge status={course.status} />
              <p className="text-sm tabular-nums">
                {course.contentCount} content · {course.assessmentType ?? "—"}
              </p>
              <p className="text-sm">{course.kpis.join(", ") || "—"}</p>
              <p className="text-sm text-muted-foreground">{course.problem ?? "—"}</p>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
