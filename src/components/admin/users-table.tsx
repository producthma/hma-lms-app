"use client";

import Link from "next/link";
import { useState } from "react";

import { SendWelcomeButton } from "@/components/admin/welcome-actions";
import { Card, CardGrid, CardTitle } from "@/components/shared/card-grid";
import { DataTable } from "@/components/shared/data-table";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import { uiTokens, type ListView } from "@/lib/ui-tokens";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  hasPassword: boolean;
  department: { name: string } | null;
  manager: { name: string } | null;
};

export function UsersTable({ users, view }: { users: UserRow[]; view: ListView }) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id),
    );
  }

  return (
    <div className="space-y-3">
      {selected.length > 0 ? (
        <SendWelcomeButton
          userIds={selected}
          label={`Send welcome emails to ${selected.length} selected`}
        />
      ) : null}
      <ListToolbar title="People" listId="users" view={view} />
      {view === "table" ? (
        <DataTable
          caption="Users"
          rows={users}
          emptyTitle="No users match these filters."
          columns={[
            {
              key: "select",
              header: "Select",
              cell: (user) => (
                <input
                  type="checkbox"
                  aria-label={`Select ${user.name}`}
                  checked={selected.includes(user.id)}
                  onChange={(event) => toggle(user.id, event.target.checked)}
                />
              ),
            },
            {
              key: "name",
              header: "Name",
              cell: (user) => (
                <Link href={`/admin/users/${user.id}`} className={uiTokens.link}>
                  {user.name}
                </Link>
              ),
            },
            { key: "email", header: "Email", cell: (user) => user.email },
            { key: "role", header: "Role", cell: (user) => user.role },
            { key: "department", header: "Department", cell: (user) => user.department?.name ?? "—" },
            { key: "manager", header: "Manager", cell: (user) => user.manager?.name ?? "—" },
            { key: "status", header: "Status", cell: (user) => <StatusBadge status={user.status} /> },
          ]}
        />
      ) : users.length === 0 ? (
        <DataTable caption="Users" rows={[]} emptyTitle="No users match these filters." columns={[]} />
      ) : (
        <CardGrid>
          {users.map((user) => (
            <Card key={user.id}>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Select ${user.name}`}
                  checked={selected.includes(user.id)}
                  onChange={(event) => toggle(user.id, event.target.checked)}
                />
                Select
              </label>
              <CardTitle>
                <Link href={`/admin/users/${user.id}`} className={uiTokens.link}>
                  {user.name}
                </Link>
              </CardTitle>
              <p className="text-sm">{user.email}</p>
              <p className="text-sm text-muted-foreground">
                {user.role} · {user.department?.name ?? "—"} · {user.manager?.name ?? "—"}
              </p>
              <StatusBadge status={user.status} />
            </Card>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
