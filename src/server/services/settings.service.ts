import type { Prisma } from "@prisma/client";

import type { Actor } from "@/server/auth/actor";
import { prisma } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { settingDefaults, settingKeys } from "@/server/lib/settings";
import { validateSetting } from "@/server/lib/settingsValidation";
import { assertAdmin } from "@/server/policies/access";

export async function listSettings(actor: Actor) {
  assertAdmin(actor);
  const rows = await prisma.setting.findMany();
  return settingKeys.map((key) => ({
    key,
    value: rows.find((row) => row.key === key)?.value ?? settingDefaults[key],
  }));
}

export async function updateSetting(actor: Actor, key: string, value: unknown) {
  assertAdmin(actor);
  const checked = validateSetting(key, value);
  if (!checked.ok) {
    throw new AppError("VALIDATION_ERROR", checked.message);
  }
  const before = await prisma.setting.findUnique({ where: { key: checked.key } });
  const saved = await prisma.setting.upsert({
    where: { key: checked.key },
    update: { value: checked.value as Prisma.InputJsonValue },
    create: { key: checked.key, value: checked.value as Prisma.InputJsonValue },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "SETTING_CHANGED",
      entityType: "Setting",
      entityId: checked.key,
      before: before ? { value: before.value } : undefined,
      after: { value: saved.value },
    },
  });
  return { key: saved.key, value: saved.value };
}
