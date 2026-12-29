import { uiTokens } from "@/lib/ui-tokens";

export function CourseSyncBanner() {
  return (
    <p className={`${uiTokens.card} text-sm`}>
      Courses, content links, and quiz questions can be edited here. Sheet sync
      is still on, so the next sync can overwrite these edits. Sync still
      matches a course by course code, content by course code and position, and
      a question by course code and question number. Reordering content or
      replacing a question can therefore be undone or duplicated by the next
      sync. Confirmed KPI results can also be overwritten by the next sync.
    </p>
  );
}
