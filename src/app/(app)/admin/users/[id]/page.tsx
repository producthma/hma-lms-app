import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ResendWelcomeButton } from "@/components/admin/welcome-actions";
import { getCurrentActor } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { getUser } from "@/server/services/user.service";

export const instant = false;

export default async function AdminUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.role !== "ADMIN") {
    redirect("/dashboard");
  }
  const { id } = await params;
  let user: Awaited<ReturnType<typeof getUser>>;
  try {
    user = await getUser(actor, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }

  return (
    <section className="space-y-4">
      <Link href="/admin/users" className="text-sm underline">
        Back to users
      </Link>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{user.name}</h1>
        <p className="text-sm text-muted-foreground">Data last synced at —</p>
      </div>
      <dl className="grid gap-2 text-sm md:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Role</dt>
          <dd>{user.role}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Department</dt>
          <dd>{user.department?.name ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Manager</dt>
          <dd>{user.manager?.name ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{user.status}</dd>
        </div>
      </dl>
      <div>
        <h2 className="font-medium">Assignments</h2>
        {user.assignmentSummary.length === 0 ? (
          <p className="text-sm text-muted-foreground">No assignments yet.</p>
        ) : (
          <ul>
            {user.assignmentSummary.map((row) => (
              <li key={row.status}>
                {row.status}: {row.count}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!user.hasPassword ? <ResendWelcomeButton userId={user.id} /> : null}
    </section>
  );
}
