"use client";

import Link from "next/link";

import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type TeamRow = { id: string; name: string };

export function TeamBrowser({ users, view }: { users: TeamRow[]; view: ListView }) {
  return (
    <div className="space-y-4">
      <ListToolbar title="Team members" listId="team" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Team"
          rows={users}
          emptyTitle="No active team members."
          columns={[
            {
              key: "name",
              header: "Name",
              cell: (user) => (
                <Link className={uiTokens.link} href={`/manager/team/${user.id}`}>{user.name}</Link>
              ),
            },
          ]}
        />
      ) : users.length === 0 ? (
        <DataTable caption="Team" rows={[]} emptyTitle="No active team members." columns={[]} />
      ) : (
        <CardGrid>
          {users.map((user) => (
            <Card key={user.id}>
              <CardTitle>
                <Link className={uiTokens.link} href={`/manager/team/${user.id}`}>{user.name}</Link>
              </CardTitle>
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
