import { Badge } from "@/components/ui/badge";
import { uiTokens } from "@/lib/ui-tokens";

const labels: Record<string, string> = {
  KPI_AUTO: "KPI",
  MANAGER: "Manager",
  SELF: "Self",
};

export function sourceLabel(source: string): string {
  return labels[source] ?? source.replaceAll("_", " ").toLowerCase();
}

export function SourceBadge({ source }: { source: string }) {
  return (
    <Badge variant="outline" className={`${uiTokens.radius} border-transparent bg-muted text-foreground`}>
      {sourceLabel(source)}
    </Badge>
  );
}
