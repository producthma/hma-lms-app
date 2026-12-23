import { redirect } from "next/navigation";

import { Card } from "@/components/shared/card-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { whatsNew } from "@/server/services/release.service";

export const instant = false;

export default async function WhatsNewPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const data = await whatsNew(actor);
  return (
    <section className={uiTokens.page}>
      <PageHeader title="What's new" description={`Version ${data.version}`} />
      {data.history.length === 0 ? (
        <EmptyState title="No release notes yet" description="Notes appear here after a version is published." />
      ) : (
        data.history.map((release) => (
          <Card key={release.version}>
            <SectionHeading>{release.version}</SectionHeading>
            <ul className="list-disc pl-5 text-sm">
              {release.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Card>
        ))
      )}
    </section>
  );
}
