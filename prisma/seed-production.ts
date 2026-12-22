import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

import { settingDefaults, settingKeys } from "../src/server/lib/settings";

/**
 * Production seed: settings defaults and one admin.
 * It does not load the fixture sheet and it does not create other users.
 * Run only against the production database, never from tests.
 */
const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim() || "Admin";
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 10) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 10 characters).");
  }
  if (process.env.DATABASE_URL_TEST && process.env.DATABASE_URL === process.env.DATABASE_URL_TEST) {
    throw new Error("Production seed must not use the test database URL.");
  }

  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: settingDefaults[key] },
    });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { name, role: "ADMIN", status: "ACTIVE", passwordHash },
    create: {
      email,
      name,
      role: "ADMIN",
      status: "ACTIVE",
      passwordHash,
      employeeCode: "ADMIN",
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
