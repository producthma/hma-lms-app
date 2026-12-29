"use client";

import Link from "next/link";
import { Suspense } from "react";
import { BookOpen } from "lucide-react";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { IconTile } from "@/components/shared/icon-tile";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { ViewToggle } from "@/components/shared/view-toggle";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type LibraryCourseRow = {
  id: string;
  title: string;
  category: string;
  durationLabel: string;
  learnerStatus: string;
  skillTags: string[];
};

export function LibraryBrowser({
  courses,
  view,
}: {
  courses: LibraryCourseRow[];
  view: ListView;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading>Courses</SectionHeading>
        <Suspense fallback={null}>
          <ViewToggle listId="library" view={view} />
        </Suspense>
      </div>
      {view === "table" ? (
        <DataTable
          caption="Published courses"
          rows={courses}
          emptyTitle="No published courses match."
          emptyDescription="Try a different search or filter."
          columns={[
            {
              key: "title",
              header: "Title",
              cell: (course) => (
                <Link className={uiTokens.link} href={`/library/${course.id}`}>
                  {course.title}
                </Link>
              ),
            },
            { key: "category", header: "Category", cell: (course) => course.category },
            { key: "duration", header: "Duration", cell: (course) => course.durationLabel },
            {
              key: "status",
              header: "Status",
              cell: (course) => <StatusBadge status={course.learnerStatus} />,
            },
            {
              key: "skills",
              header: "Skills",
              cell: (course) => course.skillTags.join(", ") || "—",
            },
          ]}
        />
      ) : courses.length === 0 ? (
        <DataTable
          caption="Published courses"
          rows={[]}
          emptyTitle="No published courses match."
          emptyDescription="Try a different search or filter."
          columns={[]}
        />
      ) : (
        <CardGrid>
          {courses.map((course) => (
            <Card key={course.id}>
              <div className="flex items-start gap-3">
                <IconTile icon={BookOpen} />
                <div className="min-w-0 space-y-2">
                  <CardTitle>
                    <Link className={uiTokens.link} href={`/library/${course.id}`}>
                      {course.title}
                    </Link>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {course.category} · {course.durationLabel}
                  </p>
                  <StatusBadge status={course.learnerStatus} />
                  <p className="text-sm">{course.skillTags.join(", ") || "—"}</p>
                </div>
              </div>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
