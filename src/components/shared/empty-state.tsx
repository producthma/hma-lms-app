import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

import { IconTile } from "@/components/shared/icon-tile";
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
    <div className={`${uiTokens.card} flex flex-col items-start gap-3`} role={role}>
      <IconTile icon={Inbox} />
      <p className={uiTokens.h3}>{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}
