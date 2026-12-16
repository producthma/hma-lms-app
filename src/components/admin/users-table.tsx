"use client";

import Link from "next/link";
import { useState } from "react";

import { SendWelcomeButton } from "@/components/admin/welcome-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

export function UsersTable({ users }: { users: UserRow[] }) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id),
    );
  }

  if (users.length === 0) {
    return <p>No users match these filters.</p>;
  }

  return (
    <div className="space-y-3">
      {selected.length > 0 ? (
        <SendWelcomeButton
          userIds={selected}
          label={`Send welcome emails to ${selected.length} selected`}
        />
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <span className="sr-only">Select</span>
            </TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Manager</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell>
                <input
                  type="checkbox"
                  aria-label={`Select ${user.name}`}
                  checked={selected.includes(user.id)}
                  onChange={(event) => toggle(user.id, event.target.checked)}
                />
              </TableCell>
              <TableCell>
                <Link href={`/admin/users/${user.id}`} className="underline">
                  {user.name}
                </Link>
              </TableCell>
              <TableCell>{user.email}</TableCell>
              <TableCell>{user.role}</TableCell>
              <TableCell>{user.department?.name ?? "—"}</TableCell>
              <TableCell>{user.manager?.name ?? "—"}</TableCell>
              <TableCell>{user.status}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
