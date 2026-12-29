import type { DepartmentStatus, Role, UserStatus } from "@prisma/client";

import { AppError } from "@/server/lib/errors";

export type OrgUser = {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  managerId: string | null;
};

export type OrgDepartment = {
  id: string;
  name: string;
  status: DepartmentStatus;
  managerId: string | null;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeName(name: string): string {
  return name.trim();
}

export function blankToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function assertDepartmentName(name: string): string {
  const normalized = normalizeName(name);
  if (normalized.length < 1 || normalized.length > 80) {
    throw new AppError("VALIDATION_ERROR", "Department name must be 1 to 80 characters");
  }
  return normalized;
}

export function assertUniqueDepartmentName(
  name: string,
  departments: OrgDepartment[],
  exceptId?: string,
): void {
  const taken = departments.some(
    (department) =>
      department.id !== exceptId && department.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    throw new AppError("CONFLICT", "A department with this name already exists");
  }
}

export function assertActiveManagerHead(
  head: OrgUser | null,
  departmentId: string | null,
): void {
  if (!head) {
    return;
  }
  if (head.role !== "MANAGER" || head.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Department head must be an active manager");
  }
  if (departmentId && head.departmentId !== departmentId) {
    throw new AppError("BUSINESS_RULE", "Department head must belong to that department");
  }
}

export function assertHeadAvailable(
  headId: string | null,
  departments: OrgDepartment[],
  departmentId: string | null,
): void {
  if (!headId) {
    return;
  }
  const taken = departments.some(
    (department) => department.managerId === headId && department.id !== departmentId,
  );
  if (taken) {
    throw new AppError("CONFLICT", "This manager already heads another department");
  }
}

export function assertCanArchiveDepartment(
  department: OrgDepartment,
  activeUserCount: number,
): void {
  if (department.status === "ARCHIVED") {
    throw new AppError("BUSINESS_RULE", "This department is already archived");
  }
  if (activeUserCount > 0) {
    throw new AppError(
      "BUSINESS_RULE",
      "Move or deactivate the active people in this department before archiving it",
    );
  }
}

export function rolePlacement(input: {
  role: Role;
  departmentId: string | null;
  managerId: string | null;
}): { departmentId: string | null; managerId: string | null } {
  if (input.role === "ADMIN") {
    if (input.departmentId || input.managerId) {
      throw new AppError("BUSINESS_RULE", "Admin accounts have no department and no manager");
    }
    return { departmentId: null, managerId: null };
  }
  if (!input.departmentId) {
    throw new AppError("VALIDATION_ERROR", "Employees and managers need a department");
  }
  if (input.role === "EMPLOYEE" && !input.managerId) {
    throw new AppError("VALIDATION_ERROR", "Employees need a manager");
  }
  return { departmentId: input.departmentId, managerId: input.managerId };
}

export function assertAssignableDepartment(department: OrgDepartment | null): void {
  if (!department || department.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "Choose an active department");
  }
}

export function assertAssignableManager(manager: OrgUser | null, userId?: string): void {
  if (!manager) {
    return;
  }
  if (userId && manager.id === userId) {
    throw new AppError("BUSINESS_RULE", "A person cannot be their own manager");
  }
  if (manager.status !== "ACTIVE" || (manager.role !== "MANAGER" && manager.role !== "ADMIN")) {
    throw new AppError("BUSINESS_RULE", "Manager must be an active manager or admin");
  }
}

export function assertUniqueEmail(email: string, users: OrgUser[], exceptId?: string): void {
  const taken = users.some(
    (user) => user.id !== exceptId && user.email === email,
  );
  if (taken) {
    throw new AppError("CONFLICT", "A user with this email already exists");
  }
}

export function assertUniqueEmployeeCode(
  employeeCode: string | null,
  users: { id: string; employeeCode: string | null }[],
  exceptId?: string,
): void {
  if (!employeeCode) {
    return;
  }
  const taken = users.some(
    (user) => user.id !== exceptId && user.employeeCode === employeeCode,
  );
  if (taken) {
    throw new AppError("CONFLICT", "A user with this employee code already exists");
  }
}

export function activeAdminCount(users: OrgUser[]): number {
  return users.filter((user) => user.role === "ADMIN" && user.status === "ACTIVE").length;
}

export function assertKeepsActiveAdmin(usersAfter: OrgUser[]): void {
  if (activeAdminCount(usersAfter) < 1) {
    throw new AppError("BUSINESS_RULE", "This change would leave no active admin");
  }
}

export function assertCanLeaveManagerRole(input: {
  user: OrgUser;
  nextRole: Role;
  nextStatus: UserStatus;
  activeReportCount: number;
  headedDepartment: OrgDepartment | null;
}): void {
  const leavingManager =
    input.user.role === "MANAGER" &&
    (input.nextRole !== "MANAGER" || input.nextStatus !== "ACTIVE");
  if (!leavingManager) {
    return;
  }
  if (input.activeReportCount > 0) {
    throw new AppError("BUSINESS_RULE", "Reassign this manager's active reports first");
  }
  if (input.headedDepartment) {
    throw new AppError("BUSINESS_RULE", "Assign a new department head before changing this manager");
  }
}

export function assertCanDeactivate(input: {
  user: OrgUser;
  users: OrgUser[];
  activeReportCount: number;
  headedDepartment: OrgDepartment | null;
}): void {
  if (input.user.status !== "ACTIVE") {
    throw new AppError("BUSINESS_RULE", "This user is already inactive");
  }
  assertCanLeaveManagerRole({
    user: input.user,
    nextRole: input.user.role,
    nextStatus: "INACTIVE",
    activeReportCount: input.activeReportCount,
    headedDepartment: input.headedDepartment,
  });
  assertKeepsActiveAdmin(
    input.users.map((user) =>
      user.id === input.user.id ? { ...user, status: "INACTIVE" } : user,
    ),
  );
}
