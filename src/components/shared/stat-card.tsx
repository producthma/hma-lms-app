import type { LucideIcon } from "lucide-react";

import { IconTile } from "@/components/shared/icon-tile";
import { uiTokens } from "@/lib/ui-tokens";

export function StatCard({
  label,
  value,
  icon,
  highlight = false,
}: {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  highlight?: boolean;
}) {
  return (
    <div className={`${uiTokens.card} ${highlight ? "bg-cream" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={uiTokens.stat}>{value}</p>
        </div>
        {icon ? <IconTile icon={icon} /> : null}
      </div>
    </div>
  );
}
