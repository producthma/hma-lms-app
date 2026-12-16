import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

import { settingDefaults, settingKeys } from "../src/server/lib/settings";

/**
 * Temporary Phase 1 seed. Inserts a few users directly.
 * Phase 2 replaces this with the fixture-sheet sync.
 *
 * Dev password for every user who can sign in: DevPassword1
 */
const DEV_PASSWORD = "DevPassword1";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: settingDefaults[key] },
    });
  }

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);
  const sales = await prisma.department.upsert({
    where: { name: "Sales" },
    update: {},
    create: { name: "Sales" },
  });
  const engineering = await prisma.department.upsert({
    where: { name: "Engineering" },
    update: {},
    create: { name: "Engineering" },
  });

  await upsertUser({
    email: "admin@example.com",
    name: "Avery Admin",
    role: "ADMIN",
    passwordHash,
    departmentId: null,
    managerId: null,
  });
  const salesManager = await upsertUser({
    email: "sales.manager@example.com",
    name: "Sam Sales",
    role: "MANAGER",
    passwordHash,
    departmentId: sales.id,
    managerId: null,
  });
  const engineeringManager = await upsertUser({
    email: "eng.manager@example.com",
    name: "Eden Engineering",
    role: "MANAGER",
    passwordHash,
    departmentId: engineering.id,
    managerId: null,
  });
  await upsertUser({
    email: "sales.employee@example.com",
    name: "Riley Sales",
    role: "EMPLOYEE",
    passwordHash,
    departmentId: sales.id,
    managerId: salesManager.id,
  });
  await upsertUser({
    email: "sales.pending@example.com",
    name: "Parker Pending",
    role: "EMPLOYEE",
    passwordHash: null,
    departmentId: sales.id,
    managerId: salesManager.id,
  });
  await upsertUser({
    email: "eng.employee@example.com",
    name: "Jordan Engineering",
    role: "EMPLOYEE",
    passwordHash,
    departmentId: engineering.id,
    managerId: engineeringManager.id,
  });
  await upsertUser({
    email: "former.employee@example.com",
    name: "Frankie Former",
    role: "EMPLOYEE",
    passwordHash,
    departmentId: sales.id,
    managerId: salesManager.id,
    status: "INACTIVE",
  });

  await prisma.department.update({
    where: { id: sales.id },
    data: { managerId: salesManager.id },
  });
  await prisma.department.update({
    where: { id: engineering.id },
    data: { managerId: engineeringManager.id },
  });

}

type SeedUser = {
  email: string;
  name: string;
  role: "EMPLOYEE" | "MANAGER" | "ADMIN";
  passwordHash: string | null;
  departmentId: string | null;
  managerId: string | null;
  status?: "ACTIVE" | "INACTIVE";
};

async function upsertUser(input: SeedUser) {
  const status = input.status ?? "ACTIVE";
  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      name: input.name,
      role: input.role,
      passwordHash: input.passwordHash,
      departmentId: input.departmentId,
      managerId: input.managerId,
      status,
      welcomeSentAt: input.passwordHash ? new Date() : null,
      deactivatedAt: status === "INACTIVE" ? new Date() : null,
    },
    create: {
      email: input.email,
      name: input.name,
      role: input.role,
      passwordHash: input.passwordHash,
      departmentId: input.departmentId,
      managerId: input.managerId,
      status,
      welcomeSentAt: input.passwordHash ? new Date() : null,
      deactivatedAt: status === "INACTIVE" ? new Date() : null,
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
