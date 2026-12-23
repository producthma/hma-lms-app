import { redirect } from "next/navigation";

import { MarkRead } from "@/components/notifications/mark-read";
import { NotificationsBrowser } from "@/components/notifications/notifications-browser";
import { PageHeader } from "@/components/shared/page-header";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listNotifications } from "@/server/services/notification.service";

export const instant = false;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const params = await searchParams;
  const view = parseListView(text(params.view)) ?? "cards";
  const rows = await listNotifications(actor, false);
  return (
    <section className={uiTokens.page}>
      <PageHeader title="Notifications" actions={<MarkRead all />} />
      <NotificationsBrowser
        view={view}
        rows={rows.map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          link: row.link,
          read: Boolean(row.readAt),
        }))}
      />
    </section>
  );
}

function text(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
