import { uiTokens } from "@/lib/ui-tokens";

export function SyncOverwriteBanner({ subject }: { subject: string }) {
  return (
    <p className={`${uiTokens.card} text-sm`}>
      {subject} can be edited here. Sheet sync is still on, so the next sync can
      overwrite these edits. A department rename can also create a second
      department, because sync still matches departments by name. Cutover is not
      done. KPIs, courses, and results are still owned by the sheet.
    </p>
  );
}
