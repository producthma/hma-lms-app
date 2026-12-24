import { formatSyncedAt } from "@/lib/format-sync";
import { getTimezone } from "@/server/lib/settings";
import { syncBanner } from "@/server/services/dashboard.service";

export async function syncedAtDescription(lastSyncedAt?: Date | string | null): Promise<string> {
  const timeZone = await getTimezone();
  const value = lastSyncedAt === undefined ? (await syncBanner()).lastSyncedAt : lastSyncedAt;
  if (!value) {
    return "Data last synced at never";
  }
  return `Data last synced at ${formatSyncedAt(value, timeZone)}`;
}
