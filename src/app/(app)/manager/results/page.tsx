import { redirect } from "next/navigation";

import { ResultGrid } from "@/components/results/result-grid";
import { ResultSyncBanner } from "@/components/results/result-sync-banner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { syncedAtDescription } from "@/lib/synced-at";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { getResultGrid } from "@/server/services/result.service";

export const instant = false;

export default async function ManagerResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const cycleKey = text(params.cycleKey);
  const grid = await getResultGrid(actor, { cycleKey: cycleKey || undefined });
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Results" description={await syncedAtDescription()} />
      <ResultSyncBanner />
      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label className="text-sm" htmlFor="result-cycle">Ended cycle</label>
          <Input id="result-cycle" name="cycleKey" defaultValue={grid.cycleKey} />
        </div>
        <Button type="submit" variant="primary">Show grid</Button>
      </form>
      <ResultGrid departmentId={grid.departmentId} cycleKey={grid.cycleKey} kpis={grid.kpis} rows={grid.rows} />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
