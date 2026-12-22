import Link from "next/link";
import { redirect } from "next/navigation";

import { MarkRead } from "@/components/notifications/mark-read";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listNotifications } from "@/server/services/notification.service";

export const instant = false;

export default async function NotificationsPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const rows = await listNotifications(actor, false);
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <MarkRead all />
      </div>
      {rows.length === 0 ? <p>No notifications yet.</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-xl border p-4">
            <p className="font-medium">{row.title}</p>
            <p className="text-sm text-muted-foreground">{row.body}</p>
            <div className="mt-2 flex items-center gap-3 text-sm">
              {row.link ? <Link className="underline" href={row.link}>Open</Link> : null}
              {row.readAt ? <span>Read</span> : <MarkRead ids={[row.id]} />}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
