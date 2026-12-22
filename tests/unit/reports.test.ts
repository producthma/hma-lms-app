import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { jsonDiff } from "@/lib/jsonDiff";
import { validateSetting } from "@/server/lib/settingsValidation";
import { reportTypes, toCsv, toXlsx } from "@/server/services/report.service";

describe("report export", () => {
  it("lists the six report types", () => {
    expect(reportTypes).toEqual([
      "training-completion",
      "kpi-health",
      "course-performance",
      "overdue-failed",
      "impact",
      "library-usage",
    ]);
  });

  it("writes CSV that Excel can open", () => {
    const csv = toCsv({ headers: ["employee", "course"], rows: [["Ada, A", "Calls"]] });
    expect(csv).toContain("employee,course");
    expect(csv).toContain("\"Ada, A\",Calls");
  });

  it("writes an XLSX workbook in memory", async () => {
    const buffer = await toXlsx({ headers: ["employee"], rows: [["Ada"]] });
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(buffer).buffer);
    expect(workbook.getWorksheet("Report")?.getRow(2).getCell(1).value).toBe("Ada");
  });
});

describe("settings validation", () => {
  it("accepts a pass mark from 1 to 100", () => {
    expect(validateSetting("passPct", 70).ok).toBe(true);
    expect(validateSetting("passPct", 0).ok).toBe(false);
    expect(validateSetting("passPct", 101).ok).toBe(false);
  });

  it("requires overload, deadline, sync interval, and welcome rate of at least 1", () => {
    expect(validateSetting("overloadWarnAt", 1).ok).toBe(true);
    expect(validateSetting("defaultDeadlineDays", 0).ok).toBe(false);
    expect(validateSetting("syncIntervalMinutes", 0).ok).toBe(false);
    expect(validateSetting("welcomeEmailsPerMinute", 0).ok).toBe(false);
  });

  it("accepts a safety stop from 1 to 100", () => {
    expect(validateSetting("syncMassDeactivationPct", 25).ok).toBe(true);
    expect(validateSetting("syncMassDeactivationPct", 0).ok).toBe(false);
  });
});

describe("audit diff", () => {
  it("shows changed fields", () => {
    expect(jsonDiff({ role: "EMPLOYEE" }, { role: "MANAGER" })).toEqual([
      { path: "role", before: "EMPLOYEE", after: "MANAGER" },
    ]);
  });
});
