import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentActor } from "@/server/auth/currentUser";
import { formatDuration } from "@/server/lib/courseRules";
import { listKpis } from "@/server/services/kpi.service";
import { listLibrary } from "@/server/services/library.service";

export const instant = false;

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const q = text(params.q);
  const category = text(params.category);
  const skill = text(params.skill);
  const format = text(params.format);
  const durationMax = text(params.durationMax);
  const kpiId = text(params.kpiId);
  const sort = text(params.sort);
  const [courses, all, kpis] = await Promise.all([
    listLibrary(actor, {
      q,
      category,
      skill,
      format: format === "VIDEO" || format === "DOCUMENT" || format === "LINK" ? format : undefined,
      durationMax: durationMax ? Number(durationMax) : undefined,
      kpiId,
      sort: sort === "newest" || sort === "duration" || sort === "title" ? sort : "title",
    }),
    listLibrary(actor, {}),
    listKpis(actor, { status: "ACTIVE" }),
  ]);
  const categories = [...new Set(all.map((course) => course.category))].sort();
  const skills = [...new Set(all.flatMap((course) => course.skillTags))].sort();
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Library</h1>
      <p className="text-sm text-muted-foreground">Published courses only. Courses are maintained in the Google Sheet.</p>
      <form className="grid gap-3 md:grid-cols-3" method="get">
        <input className="rounded-lg border px-3 py-2" name="q" placeholder="Search" defaultValue={q} />
        <select className="rounded-lg border px-3 py-2" name="category" defaultValue={category}>
          <option value="">All categories</option>
          {categories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select className="rounded-lg border px-3 py-2" name="skill" defaultValue={skill}>
          <option value="">All skills</option>
          {skills.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select className="rounded-lg border px-3 py-2" name="format" defaultValue={format}>
          <option value="">All formats</option>
          <option value="VIDEO">Video</option>
          <option value="DOCUMENT">Document</option>
          <option value="LINK">Link</option>
        </select>
        <input className="rounded-lg border px-3 py-2" name="durationMax" type="number" min={1} placeholder="Max minutes" defaultValue={durationMax} />
        <select className="rounded-lg border px-3 py-2" name="kpiId" defaultValue={kpiId}>
          <option value="">All KPIs</option>
          {kpis.map((kpi) => (
            <option key={kpi.id} value={kpi.id}>{kpi.name}</option>
          ))}
        </select>
        <select className="rounded-lg border px-3 py-2" name="sort" defaultValue={sort || "title"}>
          <option value="title">Title</option>
          <option value="newest">Newest</option>
          <option value="duration">Duration</option>
        </select>
        <button className="rounded-lg border px-3 py-2" type="submit">Filter</button>
      </form>
      {courses.length === 0 ? (
        <p>No published courses match.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((course) => (
            <Link key={course.id} href={`/library/${course.id}`} className="space-y-2 rounded-xl border p-4">
              <h2 className="text-lg font-medium">{course.title}</h2>
              <p className="text-sm text-muted-foreground">
                {course.category} · {formatDuration(course.durationMinutes)} · {course.learnerStatus}
              </p>
              <p className="text-sm">{course.skillTags.join(", ")}</p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
