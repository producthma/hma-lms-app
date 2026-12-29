import { Badge } from "@/components/ui/badge";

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
    <Badge variant="outline" className="h-6 rounded-full border-transparent bg-muted px-2.5 text-foreground">
      {sourceLabel(source)}
    </Badge>
  );
}
