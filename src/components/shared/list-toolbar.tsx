import type { ReactNode } from "react";
import { Suspense } from "react";

import { SectionHeading } from "@/components/shared/section-heading";
import { ViewToggle } from "@/components/shared/view-toggle";
import type { ListView } from "@/lib/ui-tokens";

export function ListToolbar({
  title,
  listId,
  view,
  actions,
}: {
  title: string;
  listId: string;
  view: ListView;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SectionHeading>{title}</SectionHeading>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <Suspense fallback={null}>
          <ViewToggle listId={listId} view={view} />
        </Suspense>
      </div>
    </div>
  );
}
