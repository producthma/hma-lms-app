import { settingKeys, type SettingKey } from "@/server/lib/settings";

export function validateSetting(key: string, value: unknown): { ok: true; key: SettingKey; value: unknown } | { ok: false; message: string } {
  if (!settingKeys.includes(key as SettingKey)) {
    return { ok: false, message: "Unknown setting" };
  }
  if (key === "passPct" && (!isInt(value) || value < 1 || value > 100)) {
    return { ok: false, message: "Pass mark must be from 1 to 100" };
  }
  if ((key === "overloadWarnAt" || key === "defaultDeadlineDays" || key === "syncIntervalMinutes" || key === "welcomeEmailsPerMinute") && (!isInt(value) || value < 1)) {
    return { ok: false, message: "Value must be at least 1" };
  }
  if (key === "syncMassDeactivationPct" && (!isInt(value) || value < 1 || value > 100)) {
    return { ok: false, message: "Safety stop must be from 1 to 100" };
  }
  if (key === "timezone" && (typeof value !== "string" || value.trim() === "")) {
    return { ok: false, message: "Timezone is required" };
  }
  if (key === "welcomeEmailsMode" && value !== "HOLD" && value !== "AUTO") {
    return { ok: false, message: "Welcome mode must be HOLD or AUTO" };
  }
  if (key === "reminderDays" && (!Array.isArray(value) || value.some((item) => !isInt(item) || item < 1))) {
    return { ok: false, message: "Reminder days must be positive whole numbers" };
  }
  if (key === "maintenanceMessage" && typeof value !== "string") {
    return { ok: false, message: "Maintenance message must be text" };
  }
  if (key === "featureFlags" && (!value || typeof value !== "object" || Array.isArray(value))) {
    return { ok: false, message: "Feature flags must be an object" };
  }
  return { ok: true, key: key as SettingKey, value };
}

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}
