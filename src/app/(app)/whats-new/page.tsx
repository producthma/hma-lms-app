import { redirect } from "next/navigation";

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
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">What&apos;s new</h1>
      <p className="text-sm text-muted-foreground">Version {data.version}</p>
      {data.history.map((release) => (
        <article key={release.version} className="rounded-md border p-4">
          <h2 className="font-medium">{release.version}</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {release.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
