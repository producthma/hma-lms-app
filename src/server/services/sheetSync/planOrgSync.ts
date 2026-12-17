import type {
  DbDepartment,
  DbUser,
  IssueSeverity,
  OrgSyncPlan,
  PlannedUserWrite,
  SheetGrid,
  SheetTabs,
  SyncIssueDraft,
  TabSummary,
} from "./types";

const USER_HEADERS = ["email", "name", "role", "department", "managerEmail", "status"];
const DEPARTMENT_HEADERS = ["name", "managerEmail"];
const ROLES = ["EMPLOYEE", "MANAGER", "ADMIN"] as const;
const STATUSES = ["ACTIVE", "INACTIVE"] as const;

type Role = (typeof ROLES)[number];
type Status = (typeof STATUSES)[number];

type DeptRow = { rowNumber: number; name: string; managerEmail: string };
type UserRow = {
  rowNumber: number;
  email: string;
  name: string;
  role: Role;
  department: string | null;
  managerEmail: string | null;
  jobTitle: string | null;
  employeeCode: string | null;
  status: Status;
};

export function planOrgSync(input: {
  tabs: SheetTabs;
  departments: DbDepartment[];
  users: DbUser[];
  force?: boolean;
  massDeactivationPct?: number;
}): OrgSyncPlan {
  const force = input.force ?? false;
  const massPct = input.massDeactivationPct ?? 25;
  const issues: SyncIssueDraft[] = [];
  const emptySummary = (): TabSummary => ({
    created: 0,
    updated: 0,
    unchanged: 0,
    deactivated: 0,
    errors: 0,
  });
  const summary: Record<string, TabSummary> = {
    Departments: emptySummary(),
    Users: emptySummary(),
  };

  const deptParsed = parseTab(
    "Departments",
    input.tabs.Departments,
    DEPARTMENT_HEADERS,
    "name",
    input.departments.length > 0,
    force,
    issues,
  );
  const userParsed = parseTab(
    "Users",
    input.tabs.Users,
    USER_HEADERS,
    "email",
    input.users.length > 0,
    force,
    issues,
  );

  if (deptParsed.blocked || userParsed.blocked) {
    summary.Departments.errors = issues.filter((issue) => issue.tab === "Departments" && issue.severity === "ERROR").length;
    summary.Users.errors = issues.filter((issue) => issue.tab === "Users" && issue.severity === "ERROR").length;
    return finish({
      status: issues.some((issue) => issue.code === "SAFETY_STOP_NO_ADMIN") ? "FAILED" : "PARTIAL",
      aborted: false,
      applyDepartments: !deptParsed.blocked,
      applyUsers: !userParsed.blocked,
      issues,
      departmentsToUpsert: [],
      heads: [],
      usersToUpsert: [],
      deactivateUserIds: [],
      missingFromSheet: [],
      summary,
    });
  }

  const departments = collectDepartments(deptParsed.rows, issues);
  const parsedUsers = collectUsers(userParsed.rows, departments, issues);
  const users = parsedUsers.filter((user) => {
    if (!employeeCodeMismatch(input.users, user)) {
      return true;
    }
    issues.push(
      issue(
        "ERROR",
        "Users",
        user.rowNumber,
        user.email,
        "EMPLOYEE_CODE_MISMATCH",
        "This email already belongs to a different employee code.",
      ),
    );
    return false;
  });
  const activeAdmins = users.filter((user) => user.role === "ADMIN" && user.status === "ACTIVE");
  const dbOnlyAdmins = input.users.filter(
    (user) =>
      user.role === "ADMIN" &&
      user.status === "ACTIVE" &&
      !users.some((row) => row.email === user.email || (row.employeeCode && row.employeeCode === user.employeeCode)),
  );
  if (activeAdmins.length + dbOnlyAdmins.length === 0) {
    issues.push(issue("ERROR", "Users", null, null, "SAFETY_STOP_NO_ADMIN", "The sheet would leave no active admin."));
    return finish({
      status: "FAILED",
      aborted: true,
      applyDepartments: false,
      applyUsers: false,
      issues,
      departmentsToUpsert: [],
      heads: [],
      usersToUpsert: [],
      deactivateUserIds: [],
      missingFromSheet: [],
      summary,
    });
  }

  flagInactiveManagers(users, issues);
  flagInactiveHeads(departments, users, issues);
  const blockedEmails = new Set(
    issues
      .filter((item) => item.code === "MANAGER_HAS_REPORTS" || item.code === "DEPARTMENT_NEEDS_HEAD")
      .map((item) => item.rowKey)
      .filter((key): key is string => Boolean(key)),
  );
  const applicableUsers = users.filter((user) => !blockedEmails.has(user.email));

  const deactivations = applicableUsers.filter((user) => {
    const existing = findExisting(input.users, user);
    return existing?.status === "ACTIVE" && user.status === "INACTIVE";
  });
  const activeCount = input.users.filter((user) => user.status === "ACTIVE").length;
  const deactivationPct = activeCount === 0 ? 0 : (deactivations.length / activeCount) * 100;
  let applyUsers = true;
  if (deactivationPct > massPct && !force) {
    applyUsers = false;
    issues.push(
      issue(
        "ERROR",
        "Users",
        null,
        null,
        "SAFETY_STOP_MASS_DEACTIVATION",
        `This sync would deactivate ${deactivations.length} of ${activeCount} active users.`,
      ),
    );
  }

  const departmentsToUpsert = departments.map((row) => ({
    name: row.name,
    existingId: input.departments.find((item) => item.name.toLowerCase() === row.name.toLowerCase())?.id ?? null,
  }));
  const heads = departments
    .filter((row) => {
      const manager = users.find((user) => user.email === row.managerEmail);
      return manager?.role === "MANAGER" && manager.status === "ACTIVE";
    })
    .map((row) => ({ departmentName: row.name, managerEmail: row.managerEmail }));

  const usersToUpsert: PlannedUserWrite[] = applyUsers
    ? applicableUsers.map((user) => {
        const existing = findExisting(input.users, user);
        if (existing && existing.email !== user.email) {
          issues.push(
            issue(
              "WARNING",
              "Users",
              user.rowNumber,
              user.email,
              "USER_EMAIL_CHANGED",
              `Email updated from ${existing.email} to ${user.email}.`,
            ),
          );
        }
        return {
          email: user.email,
          name: user.name,
          role: user.role,
          status: user.status,
          departmentName: user.department,
          managerEmail: user.managerEmail,
          jobTitle: user.jobTitle,
          employeeCode: user.employeeCode,
          existingId: existing?.id ?? null,
        };
      })
    : [];

  const deactivateUserIds = applyUsers
    ? deactivations.map((user) => findExisting(input.users, user)?.id).filter((id): id is string => Boolean(id))
    : [];

  const missingFromSheet = missingKeys(input.departments, input.users, departments, applicableUsers, applyUsers);

  summary.Departments.created = departmentsToUpsert.filter((row) => !row.existingId).length;
  summary.Departments.updated = departmentsToUpsert.filter((row) => row.existingId).length;
  summary.Departments.unchanged = 0;
  summary.Departments.errors = issues.filter((item) => item.tab === "Departments" && item.severity === "ERROR").length;
  summary.Users.created = usersToUpsert.filter((row) => !row.existingId).length;
  summary.Users.updated = usersToUpsert.filter((row) => row.existingId && row.status === "ACTIVE").length;
  summary.Users.deactivated = deactivateUserIds.length;
  summary.Users.errors = issues.filter((item) => item.tab === "Users" && item.severity === "ERROR").length;

  for (const missing of missingFromSheet) {
    issues.push(
      issue("WARNING", missing.tab, null, missing.key, "MISSING_FROM_SHEET", `${missing.key} is not in the sheet and was left unchanged.`),
    );
  }

  const hasErrors = issues.some((item) => item.severity === "ERROR");
  return finish({
    status: hasErrors ? "PARTIAL" : "SUCCESS",
    aborted: false,
    applyDepartments: true,
    applyUsers,
    issues,
    departmentsToUpsert,
    heads,
    usersToUpsert,
    deactivateUserIds,
    missingFromSheet,
    summary,
  });
}

function finish(plan: OrgSyncPlan): OrgSyncPlan {
  return plan;
}

function parseTab(
  tab: "Departments" | "Users",
  grid: SheetGrid | undefined,
  required: string[],
  keyHeader: string,
  dbHasRows: boolean,
  force: boolean,
  issues: SyncIssueDraft[],
): { blocked: boolean; rows: Record<string, string>[] } {
  if (!grid || grid.length === 0) {
    if (dbHasRows && !force) {
      issues.push(issue("ERROR", tab, null, null, "SAFETY_STOP_EMPTY", `${tab} is missing or empty while records exist.`));
      return { blocked: true, rows: [] };
    }
    return { blocked: false, rows: [] };
  }
  const headers = grid[0].map((cell) => cell.trim().toLowerCase());
  const missing = required.filter((name) => !headers.includes(name.toLowerCase()));
  if (missing.length > 0) {
    issues.push(
      issue("ERROR", tab, 1, null, "TAB_HEADER_MISSING", `Missing header: ${missing.join(", ")}.`),
    );
    return { blocked: true, rows: [] };
  }
  const rows: Record<string, string>[] = [];
  for (let index = 1; index < grid.length; index += 1) {
    const raw = grid[index] ?? [];
    if (raw.every((cell) => cell.trim() === "")) {
      continue;
    }
    const record: Record<string, string> = {};
    headers.forEach((header, column) => {
      if (header) {
        record[header] = (raw[column] ?? "").trim();
      }
    });
    const key = record[keyHeader.toLowerCase()] ?? "";
    if (key.startsWith("#")) {
      continue;
    }
    record.__row = String(index + 1);
    rows.push(record);
  }
  if (rows.length === 0 && dbHasRows && !force) {
    issues.push(issue("ERROR", tab, null, null, "SAFETY_STOP_EMPTY", `${tab} has no data rows while records exist.`));
    return { blocked: true, rows: [] };
  }
  return { blocked: false, rows };
}

function collectDepartments(rows: Record<string, string>[], issues: SyncIssueDraft[]): DeptRow[] {
  const seen = new Set<string>();
  const result: DeptRow[] = [];
  for (const row of rows) {
    const rowNumber = Number(row.__row);
    const name = row.name ?? "";
    const managerEmail = (row.manageremail ?? "").toLowerCase();
    if (!name || !managerEmail) {
      issues.push(issue("ERROR", "Departments", rowNumber, name || null, "REQUIRED_VALUE_MISSING", "Department name and manager email are required."));
      continue;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      issues.push(issue("ERROR", "Departments", rowNumber, name, "DUPLICATE_KEY", "Duplicate department name."));
      continue;
    }
    seen.add(key);
    result.push({ rowNumber, name, managerEmail });
  }
  return result;
}

function collectUsers(
  rows: Record<string, string>[],
  departments: DeptRow[],
  issues: SyncIssueDraft[],
): UserRow[] {
  const seenEmail = new Set<string>();
  const seenCode = new Set<string>();
  const deptNames = new Set(departments.map((row) => row.name.toLowerCase()));
  const result: UserRow[] = [];
  for (const row of rows) {
    const rowNumber = Number(row.__row);
    const email = (row.email ?? "").toLowerCase();
    const name = row.name ?? "";
    const role = parseEnum(row.role ?? "", ROLES);
    const status = parseEnum(row.status ?? "", STATUSES);
    const department = row.department ? row.department : null;
    const managerEmail = row.manageremail ? row.manageremail.toLowerCase() : null;
    const jobTitle = row.jobtitle || null;
    const employeeCode = row.employeecode || null;
    if (!email || !name || !role || !status) {
      issues.push(issue("ERROR", "Users", rowNumber, email || null, !role || !status ? "INVALID_VALUE" : "REQUIRED_VALUE_MISSING", "User email, name, role, and status are required."));
      continue;
    }
    if (seenEmail.has(email) || (employeeCode && seenCode.has(employeeCode.toLowerCase()))) {
      issues.push(issue("ERROR", "Users", rowNumber, email, "DUPLICATE_KEY", "Duplicate email or employee code."));
      continue;
    }
    seenEmail.add(email);
    if (employeeCode) {
      seenCode.add(employeeCode.toLowerCase());
    }
    if ((role === "EMPLOYEE" || role === "MANAGER") && !department) {
      issues.push(issue("ERROR", "Users", rowNumber, email, "REQUIRED_VALUE_MISSING", "Department is required."));
      continue;
    }
    if (department && !deptNames.has(department.toLowerCase())) {
      issues.push(issue("ERROR", "Users", rowNumber, email, "UNKNOWN_DEPARTMENT", `Unknown department ${department}.`));
      continue;
    }
    if (role === "EMPLOYEE" && !managerEmail) {
      issues.push(issue("ERROR", "Users", rowNumber, email, "REQUIRED_VALUE_MISSING", "Manager email is required."));
      continue;
    }
    result.push({
      rowNumber,
      email,
      name,
      role,
      department,
      managerEmail,
      jobTitle,
      employeeCode,
      status,
    });
  }
  const byEmail = new Map(result.map((user) => [user.email, user]));
  return result.filter((user) => {
    if (user.role !== "EMPLOYEE" || !user.managerEmail) {
      return true;
    }
    const manager = byEmail.get(user.managerEmail);
    if (!manager || (manager.role !== "MANAGER" && manager.role !== "ADMIN")) {
      issues.push(issue("ERROR", "Users", user.rowNumber, user.email, "UNKNOWN_MANAGER", "Manager must be an active manager or admin."));
      return false;
    }
    return true;
  });
}

function flagInactiveManagers(users: UserRow[], issues: SyncIssueDraft[]) {
  for (const user of users) {
    if (user.status !== "INACTIVE") {
      continue;
    }
    const reports = users.filter(
      (other) => other.status === "ACTIVE" && other.managerEmail === user.email,
    );
    if (reports.length > 0) {
      issues.push(issue("ERROR", "Users", user.rowNumber, user.email, "MANAGER_HAS_REPORTS", "This manager still has active reports."));
    }
  }
}

function flagInactiveHeads(departments: DeptRow[], users: UserRow[], issues: SyncIssueDraft[]) {
  for (const department of departments) {
    const head = users.find((user) => user.email === department.managerEmail);
    if (head && head.status === "INACTIVE") {
      issues.push(
        issue(
          "ERROR",
          "Departments",
          department.rowNumber,
          head.email,
          "DEPARTMENT_NEEDS_HEAD",
          `${department.name} still names an inactive head.`,
        ),
      );
    }
  }
}

function missingKeys(
  departments: DbDepartment[],
  users: DbUser[],
  sheetDepartments: DeptRow[],
  sheetUsers: UserRow[],
  applyUsers: boolean,
): { tab: string; key: string }[] {
  const missing: { tab: string; key: string }[] = [];
  const deptNames = new Set(sheetDepartments.map((row) => row.name.toLowerCase()));
  for (const department of departments) {
    if (!deptNames.has(department.name.toLowerCase())) {
      missing.push({ tab: "Departments", key: department.name });
    }
  }
  if (applyUsers) {
    const emails = new Set(sheetUsers.map((row) => row.email));
    const codes = new Set(sheetUsers.map((row) => row.employeeCode?.toLowerCase()).filter(Boolean));
    for (const user of users) {
      const present =
        emails.has(user.email) ||
        (user.employeeCode ? codes.has(user.employeeCode.toLowerCase()) : false);
      if (!present) {
        missing.push({ tab: "Users", key: user.email });
      }
    }
  }
  return missing;
}

function findExisting(users: DbUser[], row: { email: string; employeeCode: string | null }): DbUser | undefined {
  if (row.employeeCode) {
    const byCode = users.find(
      (user) => user.employeeCode?.toLowerCase() === row.employeeCode?.toLowerCase(),
    );
    if (byCode) {
      return byCode;
    }
  }
  return users.find((user) => user.email === row.email);
}

function parseEnum<T extends string>(value: string, allowed: readonly T[]): T | null {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  return allowed.find((item) => item === normalized) ?? null;
}

function issue(
  severity: IssueSeverity,
  tab: string,
  rowNumber: number | null,
  rowKey: string | null,
  code: string,
  message: string,
): SyncIssueDraft {
  return { severity, tab, rowNumber, rowKey, code, message };
}

export function employeeCodeMismatch(existing: DbUser[], row: UserRow): boolean {
  if (!row.employeeCode) {
    return false;
  }
  const byEmail = existing.find((user) => user.email === row.email);
  return Boolean(
    byEmail?.employeeCode &&
      byEmail.employeeCode.toLowerCase() !== row.employeeCode.toLowerCase(),
  );
}
