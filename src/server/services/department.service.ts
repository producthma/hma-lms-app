import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";

export async function listDepartments(actor: Actor) {
  void actor;
  const departments = await prisma.department.findMany({
    orderBy: { name: "asc" },
    include: {
      manager: { select: { id: true, name: true, email: true } },
    },
  });
  return departments.map((department) => ({
    id: department.id,
    name: department.name,
    head: department.manager,
  }));
}
