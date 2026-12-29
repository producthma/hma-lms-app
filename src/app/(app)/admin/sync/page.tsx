import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";

export const instant = false;

export default async function SyncPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return (
    <section className={uiTokens.page}>
      <PageHeader
        title="Sync"
        description="Sheet sync no longer applies. Departments, users, KPIs, courses, and results are kept in the app."
      />
      <p className={`${uiTokens.card} text-sm`}>
        Existing records, scores, and training stay in place. Recovery uses database backups.
      </p>
    </section>
  );
}
