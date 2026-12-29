import type { SyncTrigger } from "@prisma/client";

import type { SheetReader } from "./types";

/**
 * Sheet sync no longer applies. Departments, users, KPIs, courses, and results
 * stay as they are in the app. Existing SyncRun rows are left unchanged.
 */
export async function runSync(input: {
  trigger: SyncTrigger;
  actorId?: string | null;
  force?: boolean;
  reader?: SheetReader;
  now?: Date;
}) {
  void input;
  return { stopped: true as const };
}
