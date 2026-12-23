"use client";

import Link from "next/link";

import { MarkRead } from "@/components/notifications/mark-read";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type NotificationRow = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
};

export function NotificationsBrowser({
  rows,
  view,
}: {
  rows: NotificationRow[];
  view: ListView;
}) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Inbox" listId="notifications" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Notifications"
          rows={rows}
          emptyTitle="No notifications yet."
          columns={[
            { key: "title", header: "Title", cell: (row) => row.title },
            { key: "body", header: "Message", cell: (row) => row.body },
            {
              key: "status",
              header: "Status",
              cell: (row) => <StatusBadge status={row.read ? "READ" : "UNREAD"} />,
            },
            {
              key: "open",
              header: "Open",
              cell: (row) => (row.link ? <Link className={uiTokens.link} href={row.link}>Open</Link> : "—"),
            },
            {
              key: "read",
              header: "Read",
              cell: (row) => (row.read ? "Read" : <MarkRead ids={[row.id]} />),
            },
          ]}
        />
      ) : rows.length === 0 ? (
        <DataTable caption="Notifications" rows={[]} emptyTitle="No notifications yet." columns={[]} />
      ) : (
        <CardGrid>
          {rows.map((row) => (
            <Card key={row.id}>
              <CardTitle>{row.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{row.body}</p>
              <StatusBadge status={row.read ? "READ" : "UNREAD"} />
              <div className="flex items-center gap-3 text-sm">
                {row.link ? <Link className={uiTokens.link} href={row.link}>Open</Link> : null}
                {row.read ? <span>Read</span> : <MarkRead ids={[row.id]} />}
              </div>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
