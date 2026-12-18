import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getKpi } from "@/server/services/kpi.service";
import { kpiTeamResults } from "@/server/services/score.service";

export const instant = false;

export default async function ManagerKpiDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const { id } = await params;
  const loaded = await loadKpi(actor, id);
  if (!loaded) {
    notFound();
  }
  const { kpi, team } = loaded;
  return (
    <section className="space-y-6">
      <Link href="/manager/kpis" className="text-sm underline">
        Back to KPIs
      </Link>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{kpi.name}</h1>
        <p className="text-sm text-muted-foreground">
          {kpi.department.name}. Target {kpi.target} {kpi.unit}. Threshold {kpi.thresholdPct}%.{" "}
          {kpi.direction === "HIGHER_IS_BETTER" ? "Higher is better." : "Lower is better."} Training is considered
          after {kpi.consecutiveCycles} cycle{kpi.consecutiveCycles === 1 ? "" : "s"} below threshold. Read-only.
        </p>
      </div>
      <div>
        <h2 className="text-lg font-medium">Linked courses</h2>
        {kpi.courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">No courses are linked to this KPI.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {kpi.courses.map((course) => (
              <li key={course.id}>
                {course.title} ({course.courseCode}, {course.status})
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-lg font-medium">Exclusions</h2>
        {kpi.exclusions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one is excluded.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {kpi.exclusions.map((user) => (
              <li key={user.id}>
                {user.name} ({user.email})
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-medium">Team results</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Latest cycle</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Achievement</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {team.map((row) => (
              <TableRow key={row.user.id}>
                <TableCell>{row.user.name}</TableCell>
                {row.latest ? (
                  <>
                    <TableCell>{row.latest.cycleKey}</TableCell>
                    <TableCell>{row.latest.value}</TableCell>
                    <TableCell>{row.latest.achievementPct}%</TableCell>
                    <TableCell>{row.latest.status}</TableCell>
                  </>
                ) : (
                  <TableCell colSpan={4}>No result yet</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

async function loadKpi(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, id: string) {
  try {
    const kpi = await getKpi(actor, id);
    const team = await kpiTeamResults(actor, id);
    return { kpi, team };
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}
