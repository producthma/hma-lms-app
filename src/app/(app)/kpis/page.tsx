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
import { listKpis } from "@/server/services/kpi.service";

export const instant = false;

export default async function KpisPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const kpis = await listKpis(actor, { status: "ACTIVE" });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">My KPIs</h1>
      <p className="text-sm text-muted-foreground">KPIs are maintained in the Google Sheet. Results are read-only.</p>
      {kpis.length === 0 ? (
        <p>Your department has no KPI results to show yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Threshold</TableHead>
              <TableHead>Frequency</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {kpis.map((kpi) => (
              <TableRow key={kpi.id}>
                <TableCell>
                  <Link href={`/kpis/${kpi.id}`} className="underline">{kpi.name}</Link>
                </TableCell>
                <TableCell>{kpi.target} {kpi.unit}</TableCell>
                <TableCell>{kpi.thresholdPct}%</TableCell>
                <TableCell>{kpi.frequency}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
