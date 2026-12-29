import { uiTokens } from "@/lib/ui-tokens";

export function ResultSyncBanner() {
  return (
    <p className={`${uiTokens.card} text-sm`}>
      KPI results are entered here as raw values. The app calculates
      achievement and status. Drafts do not score or assign training until they
      are confirmed.
    </p>
  );
}
