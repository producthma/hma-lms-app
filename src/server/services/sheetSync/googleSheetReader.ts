import { google } from "googleapis";

import type { SheetGrid, SheetReader, SheetTabs } from "./types";

export const SHEETS_READONLY_SCOPE =
  "https://www.googleapis.com/auth/spreadsheets.readonly";

export const ORG_TAB_RANGES = [
  "Departments",
  "Users",
  "KPIs",
  "Courses",
  "CourseContent",
  "QuizQuestions",
  "KpiCourseLinks",
  "KpiExclusions",
  "Actuals",
] as const;

export function privateKeyFromEnv(raw: string | undefined): string | undefined {
  return raw?.replace(/\\n/g, "\n");
}

export function buildBatchGetRequest(spreadsheetId: string) {
  return {
    spreadsheetId,
    ranges: [...ORG_TAB_RANGES],
    valueRenderOption: "UNFORMATTED_VALUE" as const,
    dateTimeRenderOption: "FORMATTED_STRING" as const,
  };
}

function asGrid(values: unknown[][] | null | undefined): SheetGrid {
  return (values ?? []).map((row) => row.map((cell) => (cell == null ? "" : String(cell))));
}

export class GoogleSheetReader implements SheetReader {
  constructor(
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async readTabs(): Promise<SheetTabs> {
    const spreadsheetId = this.env.GOOGLE_SHEET_ID;
    const email = this.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const key = privateKeyFromEnv(this.env.GOOGLE_PRIVATE_KEY);
    if (!spreadsheetId || !email || !key) {
      throw new Error("Google Sheet credentials are not configured");
    }
    const auth = new google.auth.JWT({
      email,
      key,
      scopes: [SHEETS_READONLY_SCOPE],
    });
    const sheets = google.sheets({ version: "v4", auth });
    const response = await sheets.spreadsheets.values.batchGet(
      buildBatchGetRequest(spreadsheetId),
    );
    const ranges = response.data.valueRanges ?? [];
    const tabs: SheetTabs = {};
    for (const range of ranges) {
      const title = range.range?.split("!")[0]?.replace(/^'|'$/g, "");
      if (
        title === "Departments" ||
        title === "Users" ||
        title === "KPIs" ||
        title === "Courses" ||
        title === "CourseContent" ||
        title === "QuizQuestions" ||
        title === "KpiCourseLinks" ||
        title === "KpiExclusions" ||
        title === "Actuals"
      ) {
        tabs[title] = asGrid(range.values);
      }
    }
    return tabs;
  }
}
