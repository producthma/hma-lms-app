import { redirect } from "next/navigation";

import Link from "next/link";
import { BookOpen } from "lucide-react";

import { LibraryBrowser } from "@/components/library/library-browser";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { IconTile } from "@/components/shared/icon-tile";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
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
  const view = parseListView(text(params.view)) ?? "cards";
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
    <section className={uiTokens.page}>
      <PageHeader
        title="Library"
        description="Published courses only."
      />
      {categories.length > 0 ? (
        <div className="space-y-3">
          <SectionHeading>Categories</SectionHeading>
          <CardGrid>
            {categories.map((item) => {
              const inCategory = all.filter((course) => course.category === item);
              const count = inCategory.length;
              const skills = [...new Set(inCategory.flatMap((course) => course.skillTags))].slice(0, 3);
              const href = `/library?category=${encodeURIComponent(item)}&view=${view}`;
              const summary = skills.length > 0
                ? `${count} course${count === 1 ? "" : "s"} · ${skills.join(", ")}`
                : `${count} published course${count === 1 ? "" : "s"}`;
              return (
                <Card key={item}>
                  <div className="flex items-start gap-3">
                    <IconTile icon={BookOpen} />
                    <div className="min-w-0 space-y-2">
                      <CardTitle>{item}</CardTitle>
                      <p className="text-sm text-muted-foreground">{summary}</p>
                      <Link className={`inline-flex min-h-11 items-center text-sm md:min-h-8 ${uiTokens.link}`} href={href}>
                        Explore
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </CardGrid>
        </div>
      ) : null}
      <form key={`${q}|${category}|${skill}|${format}|${durationMax}|${kpiId}|${sort}|${view}`} className="grid gap-3 md:grid-cols-3" method="get">
        <input type="hidden" name="view" value={view} />
        <div className="space-y-1">
          <Label htmlFor="library-q">Search</Label>
          <Input id="library-q" name="q" placeholder="Search" defaultValue={q} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-category">Category</Label>
          <select id="library-category" className={uiTokens.control} name="category" defaultValue={category}>
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-skill">Skill</Label>
          <select id="library-skill" className={uiTokens.control} name="skill" defaultValue={skill}>
            <option value="">All skills</option>
            {skills.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-format">Format</Label>
          <select id="library-format" className={uiTokens.control} name="format" defaultValue={format}>
            <option value="">All formats</option>
            <option value="VIDEO">Video</option>
            <option value="DOCUMENT">Document</option>
            <option value="LINK">Link</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-duration">Max minutes</Label>
          <Input id="library-duration" name="durationMax" type="number" min={1} placeholder="Max minutes" defaultValue={durationMax} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-kpi">KPI</Label>
          <select id="library-kpi" className={uiTokens.control} name="kpiId" defaultValue={kpiId}>
            <option value="">All KPIs</option>
            {kpis.map((kpi) => (
              <option key={kpi.id} value={kpi.id}>{kpi.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="library-sort">Sort</Label>
          <select id="library-sort" className={uiTokens.control} name="sort" defaultValue={sort || "title"}>
            <option value="title">Title</option>
            <option value="newest">Newest</option>
            <option value="duration">Duration</option>
          </select>
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="primary">Filter</Button>
        </div>
      </form>
      <LibraryBrowser
        view={view}
        courses={courses.map((course) => ({
          id: course.id,
          title: course.title,
          category: course.category,
          durationLabel: course.durationLabel,
          learnerStatus: course.learnerStatus,
          skillTags: course.skillTags,
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
