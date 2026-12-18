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
import { listCatalogue } from "@/server/services/catalogue.service";

export const instant = false;

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const status = text(params.status);
  const courses = await listCatalogue(
    actor,
    status === "DRAFT" || status === "PUBLISHED" || status === "ARCHIVED" ? status : undefined,
  );
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Courses</h1>
      <p className="text-sm text-muted-foreground">Read-only catalogue. Courses are maintained in the Google Sheet.</p>
      <form method="get">
        <select className="rounded-lg border px-3 py-2" name="status" defaultValue={status}>
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <button className="ml-2 rounded-lg border px-3 py-2" type="submit">Filter</button>
      </form>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Content</TableHead>
            <TableHead>Assessment</TableHead>
            <TableHead>KPIs</TableHead>
            <TableHead>Problems</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {courses.map((course) => (
            <TableRow key={course.id}>
              <TableCell>
                <Link className="underline" href={`/admin/courses/${course.id}`}>{course.title}</Link>
              </TableCell>
              <TableCell>{course.status}</TableCell>
              <TableCell>{course.contentCount}</TableCell>
              <TableCell>{course.assessmentType ?? "—"}</TableCell>
              <TableCell>{course.kpis.join(", ") || "—"}</TableCell>
              <TableCell>{course.problem ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
