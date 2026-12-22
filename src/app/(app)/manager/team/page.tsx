import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentActor } from "@/server/auth/currentUser";
import { prisma } from "@/server/lib/db";

export const instant = false;

export default async function TeamPage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", ...(actor.role === "ADMIN" ? {} : { managerId: actor.id }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Team</h1>
      {users.length === 0 ? <p>No active team members.</p> : null}
      <ul className="space-y-2">
        {users.map((user) => (
          <li key={user.id}><Link className="underline" href={`/manager/team/${user.id}`}>{user.name}</Link></li>
        ))}
      </ul>
    </section>
  );
}
