import type { ReactNode } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function EmptyState({
  title,
  description,
  action,
  role = "status",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div className={`${uiTokens.card} space-y-2`} role={role}>
      <p className={uiTokens.h3}>{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}
