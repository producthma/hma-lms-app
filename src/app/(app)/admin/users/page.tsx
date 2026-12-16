import Link from "next/link";
import { redirect } from "next/navigation";

import { SendWelcomeButton } from "@/components/admin/welcome-actions";
import { UsersTable } from "@/components/admin/users-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listUsersSchema } from "@/schemas/users";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listUsers } from "@/server/services/user.service";

export const instant = false;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const raw = await searchParams;
  const query = listUsersSchema.parse(firstValues(raw));
  const result = await listUsers(actor, query);

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">Data last synced at —</p>
      </div>
      <p className="rounded-md border bg-muted/40 p-3 text-sm">
        Users are managed in the Google Sheet (Users tab). To remove someone,
        set their status to INACTIVE.
      </p>
      {result.pendingWelcomeCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <p>
            {result.pendingWelcomeCount}{" "}
            {result.pendingWelcomeCount === 1 ? "user is" : "users are"} waiting
            for a welcome email.
          </p>
          <SendWelcomeButton label="Send welcome emails" />
        </div>
      ) : null}
      <form className="grid gap-3 md:grid-cols-4" method="get">
        <div className="space-y-1">
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" defaultValue={query.q ?? ""} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            name="role"
            defaultValue={query.role ?? ""}
            className="h-8 w-full rounded-lg border bg-background px-2 text-sm"
          >
            <option value="">Any</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="MANAGER">Manager</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            name="status"
            defaultValue={query.status ?? ""}
            className="h-8 w-full rounded-lg border bg-background px-2 text-sm"
          >
            <option value="">Active</option>
            <option value="ACTIVE">Active only</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="includeInactive"
              value="true"
              defaultChecked={query.includeInactive}
            />
            Include inactive
          </label>
          <Button type="submit">Filter</Button>
        </div>
      </form>
      <UsersTable users={result.users} />
      <p className="text-sm text-muted-foreground">
        Page {result.meta.page} of{" "}
        {Math.max(1, Math.ceil(result.meta.total / result.meta.pageSize))} ({result.meta.total}{" "}
        users)
      </p>
      {query.page > 1 ? (
        <Link href={`/admin/users?page=${query.page - 1}`}>Previous</Link>
      ) : null}
    </section>
  );
}

function firstValues(
  raw: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (Array.isArray(value) && typeof value[0] === "string") {
      result[key] = value[0];
    }
  }
  return result;
}
