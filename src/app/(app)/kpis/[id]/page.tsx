import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { KpiTrendChart } from "@/components/charts/kpi-trend-chart";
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
import { scoreHistory } from "@/server/services/score.service";

export const instant = false;

export default async function KpiDetailPage({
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
  const { kpi, history } = loaded;
  return (
    <section className="space-y-4">
      <Link href="/kpis" className="text-sm underline">
        Back to KPIs
      </Link>
      <h1 className="text-2xl font-semibold">{kpi.name}</h1>
      <p className="text-sm text-muted-foreground">
        Target {kpi.target} {kpi.unit}. Threshold {kpi.thresholdPct}%. Read-only.
      </p>
      <LinkedCourses courses={kpi.courses} />
      <KpiTrendChart points={history} thresholdPct={kpi.thresholdPct} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cycle</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Target at time</TableHead>
            <TableHead>Achievement</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {history.map((row) => (
            <TableRow key={row.cycleKey}>
              <TableCell>{row.cycleKey}</TableCell>
              <TableCell>{row.value}</TableCell>
              <TableCell>{row.target}</TableCell>
              <TableCell>{row.achievementPct}%</TableCell>
              <TableCell>{row.status}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function LinkedCourses({
  courses,
}: {
  courses: { id: string; title: string; courseCode: string; status: string }[];
}) {
  return (
    <div>
      <h2 className="text-lg font-medium">Linked courses</h2>
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">No courses are linked to this KPI.</p>
      ) : (
        <ul className="list-disc pl-5 text-sm">
          {courses.map((course) => (
            <li key={course.id}>
              {course.status === "PUBLISHED" ? (
                <Link className="underline" href={`/library/${course.id}`}>{course.title}</Link>
              ) : (
                course.title
              )}{" "}
              ({course.courseCode}, {course.status})
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function loadKpi(actor: NonNullable<Awaited<ReturnType<typeof getCurrentActor>>>, id: string) {
  try {
    const kpi = await getKpi(actor, id);
    const history = await scoreHistory(actor, actor.id, id);
    return { kpi, history };
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) {
      return null;
    }
    throw error;
  }
}
