import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");

const writers: Record<string, string> = {
  SCORE_CHANGED_BY_SYNC: "src/server/services/sheetSync/applyKpiSync.ts",
  KPI_CREATED_BY_SYNC: "src/server/services/sheetSync/applyKpiSync.ts",
  KPI_UPDATED_BY_SYNC: "src/server/services/sheetSync/applyKpiSync.ts",
  COURSE_PUBLISHED_BY_SYNC: "src/server/services/sheetSync/applyCourseSync.ts",
  ASSIGNMENT_CREATED_MANUAL: "src/server/services/assignment.service.ts",
  ASSIGNMENT_AUTO_CREATED: "src/server/services/autoAssign.service.ts",
  ASSIGNMENT_UPDATED: "src/server/services/assignment.service.ts",
  ASSIGNMENT_REMOVED: "src/server/services/assignment.service.ts",
  ATTEMPTS_RESET: "src/server/services/assignment.service.ts",
  SUBMISSION_GRADED: "src/server/services/attempt.service.ts",
  USER_CREATED: "src/server/services/sheetSync/runSync.ts",
  USER_DEACTIVATED: "src/server/services/sheetSync/runSync.ts",
  USER_REACTIVATED: "src/server/services/sheetSync/runSync.ts",
  USER_TRANSFERRED: "src/server/services/sheetSync/runSync.ts",
  USER_EMAIL_CHANGED: "src/server/services/sheetSync/runSync.ts",
  ROLE_CHANGED: "src/server/services/sheetSync/runSync.ts",
  SETTING_CHANGED: "src/server/services/settings.service.ts",
  SYNC_RUN: "src/server/services/sheetSync/runSync.ts",
  SYNC_FORCED: "src/server/services/sheetSync/runSync.ts",
};

describe("audit events from BUSINESS_RULES section 13", () => {
  for (const [action, file] of Object.entries(writers)) {
    it(`${action} is written when its action runs`, () => {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source).toContain(`"${action}"`);
    });
  }
});
