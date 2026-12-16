import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/shared/app-shell";
import { getCurrentActor } from "@/server/auth/currentUser";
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

  return (
    <AppShell
      user={{
        name: me.name,
        email: me.email,
        role: me.role,
        emailNotifications: me.emailNotifications,
      }}
      unread={me.unreadNotificationCount}
    >
      {children}
    </AppShell>
  );
}
