import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

import { settingDefaults, settingKeys } from "../src/server/lib/settings";
import { MemorySheetReader } from "../src/server/services/sheetSync/memorySheetReader";
import { runSync } from "../src/server/services/sheetSync/runSync";

/**
 * Dev seed runs a fixture sheet through the real sync.
 * Accounts that should be able to sign in then get DevPassword1.
 * sales.pending@example.com stays without a password.
 */
const DEV_PASSWORD = "DevPassword1";

const prisma = new PrismaClient();

const fixture = {
  Departments: [
    ["name", "managerEmail"],
    ["Sales", "sales.manager@example.com"],
    ["Engineering", "eng.manager@example.com"],
  ],
  Users: [
    ["email", "name", "role", "department", "managerEmail", "jobTitle", "employeeCode", "status"],
    ["admin@example.com", "Avery Admin", "ADMIN", "", "", "", "A1", "ACTIVE"],
    ["sales.manager@example.com", "Sam Sales", "MANAGER", "Sales", "", "Manager", "S1", "ACTIVE"],
    ["eng.manager@example.com", "Eden Engineering", "MANAGER", "Engineering", "", "Manager", "E1", "ACTIVE"],
    ["sales.employee@example.com", "Riley Sales", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S2", "ACTIVE"],
    ["sales.pending@example.com", "Parker Pending", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S3", "ACTIVE"],
    ["eng.employee@example.com", "Jordan Engineering", "EMPLOYEE", "Engineering", "eng.manager@example.com", "", "E2", "ACTIVE"],
    ["former.employee@example.com", "Frankie Former", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S4", "INACTIVE"],
  ],
};

async function main(): Promise<void> {
  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: settingDefaults[key] },
    });
  }

  await runSync({
    trigger: "MANUAL",
    reader: new MemorySheetReader(fixture),
    force: true,
  });

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);
  await prisma.user.updateMany({
    where: { email: { not: "sales.pending@example.com" } },
    data: { passwordHash, welcomeSentAt: new Date() },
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
