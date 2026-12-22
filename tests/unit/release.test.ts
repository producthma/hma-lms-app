import { describe, expect, it } from "vitest";

import { notesNewerThan } from "@/lib/releaseNotes";
import { canSendEmail } from "@/server/lib/mailer";
import { contentProgress } from "@/server/lib/courseRules";
import { validateSetting } from "@/server/lib/settingsValidation";
import { safeSubmissionName, validateSubmissionFile } from "@/server/lib/trainingRules";
import nextConfig from "../../next.config";

describe("release readiness", () => {
  it("shows What's new once per version", () => {
    expect(notesNewerThan(null).map((note) => note.version)).toEqual(["1.0.0"]);
    expect(notesNewerThan("1.0.0")).toEqual([]);
  });

  it("keeps staging mail on the allow-list", () => {
    expect(canSendEmail("person@example.com", { APP_ENV: "staging" })).toBe(false);
    expect(canSendEmail("qa@example.com", { APP_ENV: "staging", EMAIL_ALLOWLIST: "qa@example.com" })).toBe(true);
    expect(canSendEmail("person@example.com", { APP_ENV: "production" })).toBe(true);
  });

  it("recalculates progress on active content only", () => {
    expect(contentProgress(["a", "gone"], ["a", "b"])).toEqual({ viewed: 1, total: 2, progressPct: 50 });
  });

  it("accepts a maintenance message and rejects a bad upload name", () => {
    expect(validateSetting("maintenanceMessage", "Tonight").ok).toBe(true);
    expect(validateSubmissionFile("notes.pdf", 10, "application/pdf").ok).toBe(true);
    expect(validateSubmissionFile("notes.pdf", 10, "application/x-msdownload").ok).toBe(false);
    expect(safeSubmissionName("../secret.pdf")).toBe("secret.pdf");
  });

  it("sets the security headers", async () => {
    const headers = await nextConfig.headers?.();
    const keys = headers?.[0]?.headers.map((header) => header.key) ?? [];
    expect(keys).toEqual(expect.arrayContaining(["Strict-Transport-Security", "X-Content-Type-Options", "Content-Security-Policy"]));
  });
});
