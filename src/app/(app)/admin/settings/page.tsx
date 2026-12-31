import { redirect } from "next/navigation";

import { SettingsForm } from "@/components/admin/settings-form";
import { TestEmailPanel } from "@/components/admin/test-email-panel";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { uiTokens } from "@/lib/ui-tokens";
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
    <section className={uiTokens.page}>
      <PageHeader title="Settings" description="Each change is written to the audit log." />
      <SettingsForm settings={settings} />
      <SectionHeading>Email</SectionHeading>
      <TestEmailPanel />
    </section>
  );
}
