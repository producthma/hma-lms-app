import { Badge } from "@/components/ui/badge";
import { uiTokens } from "@/lib/ui-tokens";

const labels: Record<string, string> = {
  NOT_STARTED: "Not started",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  PENDING_REVIEW: "Pending review",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  REMOVED: "Removed",
  OVERDUE: "Overdue",
  LATE: "Completed late",
  ON_TRACK: "On track",
  AT_RISK: "At risk",
  CRITICAL: "Critical",
};

const tones: Record<string, string> = {
  NOT_STARTED: "border-transparent bg-blue-100 text-blue-900",
  ASSIGNED: "border-transparent bg-blue-100 text-blue-900",
  IN_PROGRESS: "border-transparent bg-indigo-100 text-indigo-900",
  PENDING_REVIEW: "border-transparent bg-purple-100 text-purple-900",
  COMPLETED: "border-transparent bg-green-100 text-green-900",
  FAILED: "border-transparent bg-red-100 text-red-900",
  CANCELLED: "border-transparent bg-muted text-foreground",
  REMOVED: "border-transparent bg-muted text-foreground",
  OVERDUE: "border-red-700 bg-background text-red-800",
  LATE: "border-transparent bg-muted text-foreground",
  ON_TRACK: "border-transparent bg-green-100 text-green-900",
  AT_RISK: "border-transparent bg-amber-100 text-amber-950",
  CRITICAL: "border-transparent bg-red-100 text-red-900",
};

export function statusLabel(status: string): string {
  return labels[status] ?? status.replaceAll("_", " ").toLowerCase();
}

export function StatusBadge({ status }: { status: string }) {
  const tone = tones[status] ?? "border-transparent bg-muted text-foreground";
  return (
    <Badge variant="outline" className={`${uiTokens.radius} ${tone}`}>
      {statusLabel(status)}
    </Badge>
  );
}
