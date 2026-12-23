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
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  PARTIAL: "Partial",
  FAILED_SYNC: "Failed",
  SUCCESS: "Success",
  RUNNING: "Running",
  READ: "Read",
  UNREAD: "Unread",
};

const tones: Record<string, string> = {
  NOT_STARTED: "border-transparent bg-info-bg text-info-fg",
  ASSIGNED: "border-transparent bg-info-bg text-info-fg",
  IN_PROGRESS: "border-transparent bg-progress-bg text-progress-fg",
  PENDING_REVIEW: "border-transparent bg-warning-bg text-warning-fg",
  COMPLETED: "border-transparent bg-success-bg text-success-fg",
  FAILED: "border-transparent bg-danger-bg text-danger-fg",
  CANCELLED: "border-transparent bg-muted text-foreground",
  REMOVED: "border-transparent bg-muted text-foreground",
  OVERDUE: "border-danger-fg bg-background text-danger-fg",
  LATE: "border-transparent bg-muted text-foreground",
  ON_TRACK: "border-transparent bg-success-bg text-success-fg",
  AT_RISK: "border-transparent bg-warning-bg text-warning-fg",
  CRITICAL: "border-transparent bg-danger-bg text-danger-fg",
  DRAFT: "border-transparent bg-muted text-foreground",
  PUBLISHED: "border-transparent bg-success-bg text-success-fg",
  ARCHIVED: "border-transparent bg-muted text-foreground",
  ACTIVE: "border-transparent bg-success-bg text-success-fg",
  INACTIVE: "border-transparent bg-muted text-foreground",
  PARTIAL: "border-transparent bg-warning-bg text-warning-fg",
  SUCCESS: "border-transparent bg-success-bg text-success-fg",
  RUNNING: "border-transparent bg-info-bg text-info-fg",
  READ: "border-transparent bg-muted text-foreground",
  UNREAD: "border-transparent bg-info-bg text-info-fg",
};

export function statusLabel(status: string): string {
  return labels[status] ?? status.replaceAll("_", " ").toLowerCase();
}

export function StatusBadge({ status }: { status: string | null }) {
  if (!status) {
    return (
      <Badge variant="outline" className={`${uiTokens.radius} border-transparent bg-muted text-foreground`}>
        No score yet
      </Badge>
    );
  }
  const tone = tones[status] ?? "border-transparent bg-muted text-foreground";
  return (
    <Badge variant="outline" className={`${uiTokens.radius} ${tone}`}>
      {statusLabel(status)}
    </Badge>
  );
}
