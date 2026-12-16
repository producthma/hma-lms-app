import { PrismaClient } from "@prisma/client";

import { settingDefaults, settingKeys } from "../src/server/lib/settings";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: {
        key,
        value: settingDefaults[key],
      },
    });
  }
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
