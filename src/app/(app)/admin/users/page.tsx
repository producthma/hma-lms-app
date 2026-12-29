import Link from "next/link";
import { redirect } from "next/navigation";

import { SyncOverwriteBanner } from "@/components/admin/sync-overwrite-banner";
import { UserCreateForm } from "@/components/admin/user-forms";
import { SendWelcomeButton } from "@/components/admin/welcome-actions";
import { UsersTable } from "@/components/admin/users-table";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { syncedAtDescription } from "@/lib/synced-at";
import { parseListView, uiTokens } from "@/lib/ui-tokens";
import { listUsersSchema } from "@/schemas/users";
import { getCurrentActor } from "@/server/auth/currentUser";
import { listOrgPickers, listUsers } from "@/server/services/user.service";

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
  const view = parseListView(typeof raw.view === "string" ? raw.view : Array.isArray(raw.view) ? raw.view[0] : undefined) ?? "table";
  const [result, pickers] = await Promise.all([
    listUsers(actor, query),
    listOrgPickers(actor),
  ]);

  return (
    <section className={uiTokens.page}>
      <PageHeader title="Users" description={await syncedAtDescription()} />
      <SyncOverwriteBanner subject="Users" />
      <UserCreateForm departments={pickers.departments} managers={pickers.managers} />
      {result.pendingWelcomeCount > 0 ? (
        <div className={`flex flex-wrap items-center justify-between gap-3 ${uiTokens.card}`}>
          <p>
            {result.pendingWelcomeCount}{" "}
            {result.pendingWelcomeCount === 1 ? "user is" : "users are"} waiting
            for a welcome email.
          </p>
          <SendWelcomeButton label="Send welcome emails" />
        </div>
      ) : null}
      <form className="grid gap-3 md:grid-cols-4" method="get">
        <input type="hidden" name="view" value={view} />
        <div className="space-y-1">
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" defaultValue={query.q ?? ""} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="role">Role</Label>
          <NativeSelect id="role" name="role" defaultValue={query.role ?? ""}>
            <option value="">Any</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="MANAGER">Manager</option>
            <option value="ADMIN">Admin</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={query.status ?? ""}>
            <option value="">Active</option>
            <option value="ACTIVE">Active only</option>
            <option value="INACTIVE">Inactive</option>
          </NativeSelect>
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
          <Button type="submit" variant="primary">Filter</Button>
        </div>
      </form>
      <UsersTable users={result.users} view={view} />
      <p className="text-sm text-muted-foreground">
        Page {result.meta.page} of{" "}
        {Math.max(1, Math.ceil(result.meta.total / result.meta.pageSize))} ({result.meta.total}{" "}
        users)
      </p>
      {query.page > 1 ? (
        <Link className={uiTokens.link} href={`/admin/users?page=${query.page - 1}`}>Previous</Link>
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
