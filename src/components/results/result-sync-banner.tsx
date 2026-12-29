import { uiTokens } from "@/lib/ui-tokens";

export function ResultSyncBanner() {
  return (
    <p className={`${uiTokens.card} text-sm`}>
      KPI results can be entered here as raw values. The app calculates
      achievement and status. Drafts do not score or assign training until they
      are confirmed. Sheet sync is still on, so the next sync can overwrite a
      confirmed result when the sheet has a different final value for the same
      employee, KPI, and cycle.
    </p>
  );
}
