import { uiTokens } from "@/lib/ui-tokens";

export function KpiSyncBanner() {
  return (
    <p className={`${uiTokens.card} text-sm`}>
      KPI definitions, course links, and exclusions can be edited here. Sheet
      sync is still on, so the next sync can overwrite these edits. A KPI rename
      can also create a second KPI, because sync still matches KPIs by
      department and name. Courses, course content, and results are still owned
      by the sheet.
    </p>
  );
}
