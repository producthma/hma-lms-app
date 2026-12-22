import { redirect } from "next/navigation";

import { SettingsForm } from "@/components/admin/settings-form";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listSettings } from "@/server/services/settings.service";

export const instant = false;

export default async function SettingsPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const settings = await listSettings(actor);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="text-sm text-muted-foreground">Each change is written to the audit log.</p>
      <SettingsForm settings={settings} />
    </section>
  );
}
