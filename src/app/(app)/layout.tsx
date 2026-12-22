import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/shared/app-shell";
import { getCurrentActor } from "@/server/auth/currentUser";
import { shellNotices, whatsNew } from "@/server/services/release.service";
import { getMe } from "@/server/services/user.service";

export const instant = false;

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }

  let me: Awaited<ReturnType<typeof getMe>>;
  try {
    me = await getMe(actor);
  } catch {
    redirect("/login");
  }

  const [notices, news] = await Promise.all([shellNotices(), whatsNew(actor)]);

  return (
    <AppShell
      user={{
        name: me.name,
        email: me.email,
        role: me.role,
        emailNotifications: me.emailNotifications,
      }}
      unread={me.unreadNotificationCount}
      version={notices.version}
      staging={notices.staging}
      maintenanceMessage={notices.maintenanceMessage}
      showWhatsNew={news.notes.length > 0}
      notes={news.notes[0]?.notes ?? []}
    >
      {children}
    </AppShell>
  );
}
