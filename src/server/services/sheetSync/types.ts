export type SheetGrid = string[][];

export type SheetTabs = {
  Departments?: SheetGrid;
  Users?: SheetGrid;
  KPIs?: SheetGrid;
  Courses?: SheetGrid;
  CourseContent?: SheetGrid;
  QuizQuestions?: SheetGrid;
  KpiCourseLinks?: SheetGrid;
  KpiExclusions?: SheetGrid;
  Actuals?: SheetGrid;
};

export interface SheetReader {
  readTabs(): Promise<SheetTabs>;
}

export type IssueSeverity = "ERROR" | "WARNING";

export type SyncIssueDraft = {
  severity: IssueSeverity;
  tab: string;
  rowNumber: number | null;
  rowKey: string | null;
  code: string;
  message: string;
};

export type TabSummary = {
  created: number;
  updated: number;
  unchanged: number;
  deactivated: number;
  errors: number;
};

export type DbDepartment = {
  id: string;
  name: string;
  managerId: string | null;
};

export type DbUser = {
  id: string;
  email: string;
  name: string;
  role: "EMPLOYEE" | "MANAGER" | "ADMIN";
  status: "ACTIVE" | "INACTIVE";
  departmentName: string | null;
  managerEmail: string | null;
  jobTitle: string | null;
  employeeCode: string | null;
};

export type PlannedUserWrite = {
  email: string;
  name: string;
  role: DbUser["role"];
  status: DbUser["status"];
  departmentName: string | null;
  managerEmail: string | null;
  jobTitle: string | null;
  employeeCode: string | null;
  existingId: string | null;
};

export type OrgSyncPlan = {
  status: "SUCCESS" | "PARTIAL" | "FAILED";
  aborted: boolean;
  applyDepartments: boolean;
  applyUsers: boolean;
  issues: SyncIssueDraft[];
  departmentsToUpsert: { name: string; existingId: string | null }[];
  heads: { departmentName: string; managerEmail: string }[];
  usersToUpsert: PlannedUserWrite[];
  deactivateUserIds: string[];
  missingFromSheet: { tab: string; key: string }[];
  summary: Record<string, TabSummary>;
};
