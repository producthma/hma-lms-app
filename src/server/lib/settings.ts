import type { Prisma } from "@prisma/client";

import { prisma } from "@/server/lib/db";

export type WelcomeEmailsMode = "HOLD" | "AUTO";

export type SettingValues = {
  passPct: number;
  overloadWarnAt: number;
  defaultDeadlineDays: number;
  timezone: string;
  welcomeEmailsMode: WelcomeEmailsMode;
  welcomeEmailsPerMinute: number;
  reminderDays: number[];
  maintenanceMessage: string;
  featureFlags: Record<string, { enabled: boolean; adminsOnly?: boolean; departments?: string[] }>;
};

export const settingDefaults: SettingValues = {
  passPct: 70,
  overloadWarnAt: 5,
  defaultDeadlineDays: 30,
  timezone: "Asia/Kolkata",
  welcomeEmailsMode: "HOLD",
  welcomeEmailsPerMinute: 20,
  reminderDays: [7, 1],
  maintenanceMessage: "",
  featureFlags: {},
};

export const settingKeys = [
  "passPct",
  "overloadWarnAt",
  "defaultDeadlineDays",
  "timezone",
  "welcomeEmailsMode",
  "welcomeEmailsPerMinute",
  "reminderDays",
  "maintenanceMessage",
  "featureFlags",
] as const satisfies readonly (keyof SettingValues)[];

export type SettingKey = (typeof settingKeys)[number];

type NumberSettingKey =
  | "passPct"
  | "overloadWarnAt"
  | "defaultDeadlineDays"
  | "welcomeEmailsPerMinute";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isWelcomeEmailsMode(value: unknown): value is WelcomeEmailsMode {
  return value === "HOLD" || value === "AUTO";
}

function isReminderDays(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

async function readRaw(key: SettingKey): Promise<Prisma.JsonValue | null> {
  const row = await prisma.setting.findUnique({
    where: { key },
    select: { value: true },
  });
  return row?.value ?? null;
}

async function readNumber(key: NumberSettingKey): Promise<number> {
  const value = await readRaw(key);
  return isFiniteNumber(value) ? value : settingDefaults[key];
}

export function getPassPct(): Promise<number> {
  return readNumber("passPct");
}

export function getOverloadWarnAt(): Promise<number> {
  return readNumber("overloadWarnAt");
}

export function getDefaultDeadlineDays(): Promise<number> {
  return readNumber("defaultDeadlineDays");
}

export function getWelcomeEmailsPerMinute(): Promise<number> {
  return readNumber("welcomeEmailsPerMinute");
}

export async function getTimezone(): Promise<string> {
  const value = await readRaw("timezone");
  return typeof value === "string" && value.length > 0
    ? value
    : settingDefaults.timezone;
}

export async function getWelcomeEmailsMode(): Promise<WelcomeEmailsMode> {
  const value = await readRaw("welcomeEmailsMode");
  return isWelcomeEmailsMode(value) ? value : settingDefaults.welcomeEmailsMode;
}

export async function getReminderDays(): Promise<number[]> {
  const value = await readRaw("reminderDays");
  return isReminderDays(value) ? [...value] : [...settingDefaults.reminderDays];
}

export async function getMaintenanceMessage(): Promise<string> {
  const value = await readRaw("maintenanceMessage");
  return typeof value === "string" ? value : settingDefaults.maintenanceMessage;
}
