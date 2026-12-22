import Link from "next/link";
import { redirect } from "next/navigation";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCurrentActor } from "@/server/auth/currentUser";
import { getSyncRun, getSyncStatus, listSyncRuns } from "@/server/services/sheetSync/syncQueries";

import { SyncNowButton } from "./sync-now-button";

export const instant = false;

export default async function SyncPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const status = await getSyncStatus(actor);
  const runs = await listSyncRuns();
  const latest = status.runId ? await getSyncRun(status.runId) : null;
  const staging = process.env.APP_ENV === "staging";

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Sync</h1>
        <p className="text-sm text-muted-foreground">
          Data last synced at {status.lastSyncedAt ? status.lastSyncedAt.toISOString() : "—"}
        </p>
      </div>
      {staging ? (
        <p className="rounded-md border border-amber-500 p-3 text-sm">STAGING environment. This sync does not use the production sheet.</p>
      ) : null}
      {status.status === "PARTIAL" || status.status === "FAILED" || status.stale ? (
        <p className="rounded-md border p-3 text-sm" role="status">
          The latest sync is {status.status ?? "missing"}
          {status.stale ? " or older than three intervals" : ""}.
        </p>
      ) : null}
      <SyncNowButton />
      {latest ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Issues</h2>
            <Link href={`/api/sync/runs/${latest.id}?format=csv`} className="text-sm underline">
              Download CSV
            </Link>
          </div>
          {latest.issues.length === 0 ? (
            <p className="text-sm text-muted-foreground">No issues in the latest run.</p>
          ) : (
            <Table>
              <caption className="sr-only">Sync issues</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>Tab</TableHead>
                  <TableHead>Row</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Message</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {latest.issues.map((issue) => (
                  <TableRow key={issue.id}>
                    <TableCell>{issue.tab}</TableCell>
                    <TableCell>{issue.rowNumber ?? "—"}</TableCell>
                    <TableCell>{issue.rowKey ?? "—"}</TableCell>
                    <TableCell>{issue.code}</TableCell>
                    <TableCell>{issue.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      ) : null}
      <div>
        <h2 className="font-medium">Recent runs</h2>
        <ul className="text-sm">
          {runs.map((run) => (
            <li key={run.id}>
              {run.startedAt.toISOString()} — {run.status}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
