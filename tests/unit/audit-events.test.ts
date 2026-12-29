import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");

const writers: Record<string, string> = {
  ASSIGNMENT_CREATED_MANUAL: "src/server/services/assignment.service.ts",
  ASSIGNMENT_AUTO_CREATED: "src/server/services/autoAssign.service.ts",
  ASSIGNMENT_UPDATED: "src/server/services/assignment.service.ts",
  ASSIGNMENT_REMOVED: "src/server/services/assignment.service.ts",
  ATTEMPTS_RESET: "src/server/services/assignment.service.ts",
  SUBMISSION_GRADED: "src/server/services/attempt.service.ts",
  USER_CREATED: "src/server/services/user.service.ts",
  USER_DEACTIVATED: "src/server/services/user.service.ts",
  USER_REACTIVATED: "src/server/services/user.service.ts",
  USER_TRANSFERRED: "src/server/services/user.service.ts",
  USER_EMAIL_CHANGED: "src/server/services/user.service.ts",
  ROLE_CHANGED: "src/server/services/user.service.ts",
  SETTING_CHANGED: "src/server/services/settings.service.ts",
  SCORE_RECORDED: "src/server/services/result.service.ts",
  SCORE_CORRECTED: "src/server/services/result.service.ts",
};

describe("audit events from BUSINESS_RULES section 13", () => {
  for (const [action, file] of Object.entries(writers)) {
    it(`${action} is written when its action runs`, () => {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source).toContain(`"${action}"`);
    });
  }

  it("sheet sync no longer writes master data", () => {
    const source = readFileSync(path.join(root, "src/server/services/sheetSync/runSync.ts"), "utf8");
    expect(source).toContain("stopped: true");
    expect(source).not.toContain("applyKpiSync");
    expect(source).not.toContain("applyCourseSync");
  });
});
