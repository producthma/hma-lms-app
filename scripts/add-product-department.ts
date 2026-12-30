/**
 * Create the Product department, its four people, 17 monthly KPIs, and personal assignments.
 *
 * Dry run by default. Pass --apply to write.
 * Never deletes or updates existing rows. Safe to run again.
 * Does not set passwords. New users stay on the welcome / set-password flow.
 *
 *   npm run add-product-department
 *   npm run add-product-department -- --apply --actor-email admin@example.com
 */

import { readFileSync } from "node:fs";

import { Prisma, PrismaClient } from "@prisma/client";

import {
  PRODUCT_APPLY_MAX_WAIT_MS,
  PRODUCT_APPLY_TIMEOUT_MS,
  PRODUCT_DEPARTMENT_NAME,
  PRODUCT_KPIS,
  PRODUCT_PEOPLE,
  PRODUCT_THRESHOLD_PCT,
  parseProductScriptArgs,
  plannedAssignments,
  type ProductPersonKey,
} from "../src/server/lib/productDepartmentCatalog";

loadEnvFile(".env");

type Action = "create" | "skip" | "blocked";

type Line = {
  action: Action;
  text: string;
};

type DbClient = PrismaClient | Prisma.TransactionClient;

type Written = {
  department: boolean;
  users: string[];
  kpis: string[];
  assignments: { kpiName: string; email: string }[];
  head: boolean;
};

async function main(): Promise<void> {
  const args = parseProductScriptArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const prisma = new PrismaClient();
  let applyCommitted = false;
  try {
    const plan = await buildPlan(prisma, args.actorEmail, args.apply);
    printSummary(args.apply, plan);
    if (plan.blocked.length > 0) {
      process.exitCode = 1;
      return;
    }
    if (!args.apply) {
      return;
    }
    const written = await applyPlan(prisma, args.actorEmail);
    applyCommitted = true;
    printWritten(written);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Product department setup failed.";
    console.error(message);
    if (args.apply) {
      console.error(
        applyCommitted
          ? "Apply failed after the write committed. Product records were written."
          : "Apply failed. Nothing was written.",
      );
    } else {
      console.error("Nothing was written.");
    }
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

type Plan = {
  actorId: string | null;
  departmentId: string | null;
  departmentCreated: boolean;
  setHead: boolean;
  lines: Line[];
  blocked: string[];
  creates: {
    department: boolean;
    users: ProductPersonKey[];
    kpis: string[];
    assignments: { kpiName: string; person: ProductPersonKey; personalTarget: number }[];
    head: boolean;
  };
};

async function buildPlan(
  prisma: DbClient,
  actorEmail: string | null,
  apply: boolean,
): Promise<Plan> {
  const lines: Line[] = [];
  const blocked: string[] = [];
  const creates: Plan["creates"] = {
    department: false,
    users: [],
    kpis: [],
    assignments: [],
    head: false,
  };

  let actorId: string | null = null;
  if (apply && !actorEmail) {
    blocked.push("Apply needs --actor-email of an active admin, so the audit log names who ran it.");
  }
  if (actorEmail) {
    const actor = await prisma.user.findUnique({
      where: { email: actorEmail },
      select: { id: true, role: true, status: true },
    });
    if (!actor || actor.role !== "ADMIN" || actor.status !== "ACTIVE") {
      blocked.push(`Actor ${actorEmail} is not an active admin.`);
    } else {
      actorId = actor.id;
    }
  }

  const department = await prisma.department.findFirst({
    where: { name: { equals: PRODUCT_DEPARTMENT_NAME, mode: "insensitive" } },
    select: { id: true, name: true, status: true, managerId: true },
  });
  if (!department) {
    creates.department = true;
    lines.push({ action: "create", text: `Department ${PRODUCT_DEPARTMENT_NAME}` });
  } else if (department.status !== "ACTIVE") {
    blocked.push(`Department ${department.name} exists but is not active. Left unchanged.`);
    lines.push({ action: "blocked", text: `Department ${department.name} is not active` });
  } else {
    lines.push({ action: "skip", text: `Department ${department.name} already exists` });
  }

  const emails = PRODUCT_PEOPLE.map((person) => person.email);
  const existingUsers = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      departmentId: true,
      managerId: true,
    },
  });
  const usersByEmail = new Map(existingUsers.map((user) => [user.email, user]));
  const sabir = PRODUCT_PEOPLE.find((person) => person.key === "sabir");
  if (!sabir) {
    throw new Error("Sabir is missing from the catalogue.");
  }

  for (const person of PRODUCT_PEOPLE) {
    const existing = usersByEmail.get(person.email);
    if (!existing) {
      creates.users.push(person.key);
      lines.push({
        action: "create",
        text: `User ${person.name} <${person.email}> ${person.role}`,
      });
      continue;
    }
    const departmentOk =
      !department || existing.departmentId === department.id || creates.department;
    const roleOk = existing.role === person.role && existing.status === "ACTIVE";
    if (!department || !departmentOk || !roleOk || existing.departmentId !== department.id) {
      blocked.push(
        `User ${person.email} already exists and was left unchanged. It is not an active ${person.role} in ${PRODUCT_DEPARTMENT_NAME}.`,
      );
      lines.push({ action: "blocked", text: `User ${person.email} left unchanged` });
      continue;
    }
    lines.push({ action: "skip", text: `User ${person.email} already exists` });
  }

  const sabirExisting = usersByEmail.get(sabir.email);
  const sabirWillExist = Boolean(sabirExisting) || creates.users.includes("sabir");
  if (creates.department && sabirWillExist) {
    creates.head = true;
    lines.push({ action: "create", text: `Set ${sabir.name} as the ${PRODUCT_DEPARTMENT_NAME} head` });
  } else if (department && sabirExisting && department.managerId === sabirExisting.id) {
    lines.push({ action: "skip", text: `${PRODUCT_DEPARTMENT_NAME} head is already ${sabir.name}` });
  } else if (department) {
    lines.push({
      action: "skip",
      text: `${PRODUCT_DEPARTMENT_NAME} head left unchanged`,
    });
  }

  const existingKpis = department
    ? await prisma.kpi.findMany({
        where: { departmentId: department.id },
        select: { id: true, name: true },
      })
    : [];
  const kpiByName = new Map(existingKpis.map((kpi) => [kpi.name.toLowerCase(), kpi]));
  for (const kpi of PRODUCT_KPIS) {
    if (kpiByName.has(kpi.name.toLowerCase())) {
      lines.push({ action: "skip", text: `KPI ${kpi.name} already exists` });
    } else {
      creates.kpis.push(kpi.name);
      lines.push({
        action: "create",
        text: `KPI ${kpi.name} · monthly · target ${kpi.target} ${kpi.unit} · threshold ${PRODUCT_THRESHOLD_PCT}`,
      });
    }
  }

  const existingAssignments =
    department && existingKpis.length > 0
      ? await prisma.kpiAssignment.findMany({
          where: { kpiId: { in: existingKpis.map((kpi) => kpi.id) } },
          select: { kpiId: true, userId: true },
        })
      : [];
  const assignmentKeys = new Set(existingAssignments.map((row) => `${row.kpiId}:${row.userId}`));
  for (const row of plannedAssignments()) {
    const person = PRODUCT_PEOPLE.find((item) => item.key === row.person);
    const user = person ? usersByEmail.get(person.email) : undefined;
    const kpi = kpiByName.get(row.kpiName.toLowerCase());
    if (kpi && user && assignmentKeys.has(`${kpi.id}:${user.id}`)) {
      continue;
    }
    creates.assignments.push(row);
  }
  lines.push({
    action: creates.assignments.length > 0 ? "create" : "skip",
    text: `Personal KPI assignments to add: ${creates.assignments.length} of ${plannedAssignments().length}`,
  });

  return {
    actorId,
    departmentId: department?.id ?? null,
    departmentCreated: creates.department,
    setHead: creates.head,
    lines,
    blocked,
    creates,
  };
}

async function applyPlan(prisma: PrismaClient, actorEmail: string | null): Promise<Written> {
  return prisma.$transaction(
    async (tx) => {
      const plan = await buildPlan(tx, actorEmail, true);
      if (plan.blocked.length > 0) {
        throw new Error(plan.blocked.join(" "));
      }
      if (!plan.actorId) {
        throw new Error("Apply needs an active admin actor.");
      }
      return writeMissing(tx, plan);
    },
    {
      timeout: PRODUCT_APPLY_TIMEOUT_MS,
      maxWait: PRODUCT_APPLY_MAX_WAIT_MS,
    },
  );
}

async function writeMissing(tx: Prisma.TransactionClient, plan: Plan): Promise<Written> {
  const actorId = plan.actorId;
  if (!actorId) {
    throw new Error("Apply needs an active admin actor.");
  }

  const written: Written = {
    department: false,
    users: [],
    kpis: [],
    assignments: [],
    head: false,
  };
  const audits: Prisma.AuditLogCreateManyInput[] = [];

  let departmentId = plan.departmentId;
  if (plan.creates.department) {
    const saved = await tx.department.create({
      data: { name: PRODUCT_DEPARTMENT_NAME, status: "ACTIVE" },
    });
    departmentId = saved.id;
    written.department = true;
    audits.push({
      actorId,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: saved.id,
      after: { name: saved.name, managerId: null, status: saved.status },
    });
  }
  if (!departmentId) {
    throw new Error("Product department is missing.");
  }

  const emails = PRODUCT_PEOPLE.map((person) => person.email);
  const existingUsers = await tx.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const existingEmails = new Set(existingUsers.map((user) => user.email));
  const missingPeople = PRODUCT_PEOPLE.filter((person) => !existingEmails.has(person.email));

  const sabir = PRODUCT_PEOPLE.find((person) => person.key === "sabir");
  if (!sabir) {
    throw new Error("Sabir is missing from the catalogue.");
  }

  const missingSabir = missingPeople.find((person) => person.key === "sabir");
  if (missingSabir) {
    await tx.user.createMany({
      data: [
        {
          name: missingSabir.name,
          email: missingSabir.email,
          role: missingSabir.role,
          status: "ACTIVE",
          departmentId,
          managerId: null,
          jobTitle: missingSabir.jobTitle,
          passwordHash: null,
          welcomeSentAt: null,
        },
      ],
      skipDuplicates: true,
    });
  }

  const usersAfterSabir = await tx.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const userIds = new Map<ProductPersonKey, string>();
  for (const person of PRODUCT_PEOPLE) {
    const row = usersAfterSabir.find((user) => user.email === person.email);
    if (row) {
      userIds.set(person.key, row.id);
    }
  }
  const sabirId = userIds.get("sabir");
  if (!sabirId) {
    throw new Error("Sabir must exist before employees are created.");
  }

  const missingEmployees = missingPeople.filter((person) => person.role === "EMPLOYEE");
  if (missingEmployees.length > 0) {
    await tx.user.createMany({
      data: missingEmployees.map((person) => ({
        name: person.name,
        email: person.email,
        role: person.role,
        status: "ACTIVE" as const,
        departmentId,
        managerId: sabirId,
        jobTitle: person.jobTitle,
        passwordHash: null,
        welcomeSentAt: null,
      })),
      skipDuplicates: true,
    });
  }

  const usersAfterWrite = await tx.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  for (const person of PRODUCT_PEOPLE) {
    const row = usersAfterWrite.find((user) => user.email === person.email);
    if (!row) {
      throw new Error(`User ${person.email} is missing after write.`);
    }
    userIds.set(person.key, row.id);
    if (!existingEmails.has(person.email)) {
      written.users.push(person.email);
      audits.push({
        actorId,
        action: "USER_CREATED",
        entityType: "User",
        entityId: row.id,
        after: { email: row.email, role: person.role },
      });
    }
  }

  if (plan.creates.head) {
    const headId = userIds.get("sabir");
    const current = await tx.department.findUnique({
      where: { id: departmentId },
      select: { managerId: true },
    });
    if (headId && current && current.managerId == null) {
      await tx.department.update({
        where: { id: departmentId },
        data: { managerId: headId },
      });
      written.head = true;
      audits.push({
        actorId,
        action: "DEPARTMENT_HEAD_CHANGED",
        entityType: "Department",
        entityId: departmentId,
        before: { managerId: null },
        after: { managerId: headId },
      });
    }
  }

  const existingKpis = await tx.kpi.findMany({
    where: { departmentId },
    select: { id: true, name: true },
  });
  const kpiByName = new Map(existingKpis.map((kpi) => [kpi.name.toLowerCase(), kpi]));
  const missingKpis = PRODUCT_KPIS.filter((kpi) => !kpiByName.has(kpi.name.toLowerCase()));
  if (missingKpis.length > 0) {
    await tx.kpi.createMany({
      data: missingKpis.map((kpi) => ({
        departmentId,
        name: kpi.name,
        description: kpi.description,
        unit: kpi.unit,
        direction: "HIGHER_IS_BETTER" as const,
        target: new Prisma.Decimal(kpi.target),
        thresholdPct: PRODUCT_THRESHOLD_PCT,
        frequency: "MONTHLY" as const,
        weight: kpi.weight == null ? null : new Prisma.Decimal(kpi.weight),
        status: "ACTIVE" as const,
      })),
      skipDuplicates: true,
    });
  }

  const kpisAfterWrite = await tx.kpi.findMany({
    where: { departmentId },
    select: { id: true, name: true },
  });
  const kpiIds = new Map<string, string>();
  for (const kpi of PRODUCT_KPIS) {
    const row = kpisAfterWrite.find((item) => item.name.toLowerCase() === kpi.name.toLowerCase());
    if (!row) {
      throw new Error(`KPI ${kpi.name} is missing after write.`);
    }
    kpiIds.set(kpi.name, row.id);
    if (!kpiByName.has(kpi.name.toLowerCase())) {
      written.kpis.push(kpi.name);
      audits.push({
        actorId,
        action: "KPI_CREATED",
        entityType: "Kpi",
        entityId: row.id,
        after: { name: row.name, departmentId, target: kpi.target, status: "ACTIVE" },
      });
    }
  }

  const existingAssignments = await tx.kpiAssignment.findMany({
    where: { kpiId: { in: [...kpiIds.values()] } },
    select: { kpiId: true, userId: true },
  });
  const assignmentKeys = new Set(existingAssignments.map((row) => `${row.kpiId}:${row.userId}`));
  const missingAssignments: { kpiId: string; userId: string; kpiName: string; email: string; personalTarget: number }[] = [];
  for (const row of plannedAssignments()) {
    const kpiId = kpiIds.get(row.kpiName);
    const person = PRODUCT_PEOPLE.find((item) => item.key === row.person);
    const userId = userIds.get(row.person);
    if (!kpiId || !person || !userId) {
      throw new Error("Personal KPI assignment is missing a KPI or user.");
    }
    if (assignmentKeys.has(`${kpiId}:${userId}`)) {
      continue;
    }
    missingAssignments.push({
      kpiId,
      userId,
      kpiName: row.kpiName,
      email: person.email,
      personalTarget: row.personalTarget,
    });
  }
  if (missingAssignments.length > 0) {
    await tx.kpiAssignment.createMany({
      data: missingAssignments.map((row) => ({
        kpiId: row.kpiId,
        userId: row.userId,
        personalTarget: new Prisma.Decimal(row.personalTarget),
        assignedById: actorId,
      })),
      skipDuplicates: true,
    });
  }

  const assignmentsAfterWrite = await tx.kpiAssignment.findMany({
    where: { kpiId: { in: [...kpiIds.values()] } },
    select: { id: true, kpiId: true, userId: true, personalTarget: true },
  });
  const assignmentAfterKeys = new Set(assignmentsAfterWrite.map((row) => `${row.kpiId}:${row.userId}`));
  for (const row of missingAssignments) {
    if (!assignmentAfterKeys.has(`${row.kpiId}:${row.userId}`)) {
      throw new Error("Personal KPI assignment is missing after write.");
    }
    written.assignments.push({ kpiName: row.kpiName, email: row.email });
    const saved = assignmentsAfterWrite.find((item) => item.kpiId === row.kpiId && item.userId === row.userId);
    audits.push({
      actorId,
      action: "KPI_PERSON_ASSIGNED",
      entityType: "KpiAssignment",
      entityId: saved?.id ?? row.kpiId,
      after: { userId: row.userId, kpiId: row.kpiId, personalTarget: row.personalTarget, status: "ACTIVE" },
    });
  }

  if (audits.length > 0) {
    await tx.auditLog.createMany({ data: audits });
  }

  return written;
}

function printSummary(apply: boolean, plan: Plan): void {
  console.log(apply ? "Product department setup (apply)" : "Product department setup (dry run)");
  console.log(
    apply
      ? "Writing only missing records. Existing rows are not changed or deleted."
      : "No changes written. Re-run with --apply --actor-email <admin email> to write.",
  );
  console.log("Passwords are not set. After apply, an admin sends the welcome email from Users. Each person sets a password from that link.");
  console.log("Rutvi's builds KPI is stored as the on-time rate 95, unit %.");
  console.log("Shared KPI weights are left empty because Sabir's weight differs from the other three.");
  console.log("");
  for (const line of plan.lines) {
    console.log(`${line.action.padEnd(8)} ${line.text}`);
  }
  if (plan.blocked.length > 0) {
    console.log("");
    console.log("Blocked:");
    for (const item of plan.blocked) {
      console.log(`- ${item}`);
    }
  }
  console.log("");
  printCounts(apply ? "Plan" : "Dry run", plan);
}

function printCounts(label: string, plan: Plan): void {
  console.log(
    `${label}: department ${plan.creates.department ? 1 : 0}, users ${plan.creates.users.length}, KPIs ${plan.creates.kpis.length}, assignments ${plan.creates.assignments.length}, head ${plan.creates.head ? 1 : 0}, blocked ${plan.blocked.length}`,
  );
}

function printWritten(written: Written): void {
  console.log("");
  const wroteAnything =
    written.department ||
    written.users.length > 0 ||
    written.kpis.length > 0 ||
    written.assignments.length > 0 ||
    written.head;
  if (!wroteAnything) {
    console.log("Wrote nothing. Every Product record was already present. Existing rows were left unchanged.");
    return;
  }
  console.log("Wrote the missing Product records. Existing rows were left unchanged.");
  if (written.department) {
    console.log(`wrote    Department ${PRODUCT_DEPARTMENT_NAME}`);
  }
  for (const email of written.users) {
    console.log(`wrote    User ${email}`);
  }
  if (written.head) {
    console.log(`wrote    ${PRODUCT_DEPARTMENT_NAME} head`);
  }
  for (const name of written.kpis) {
    console.log(`wrote    KPI ${name}`);
  }
  for (const row of written.assignments) {
    console.log(`wrote    Assignment ${row.kpiName} · ${row.email}`);
  }
  console.log(
    `Wrote: department ${written.department ? 1 : 0}, users ${written.users.length}, KPIs ${written.kpis.length}, assignments ${written.assignments.length}, head ${written.head ? 1 : 0}`,
  );
}

function loadEnvFile(file: string): void {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const cut = trimmed.indexOf("=");
      if (cut < 1) {
        continue;
      }
      const key = trimmed.slice(0, cut).trim();
      let value = trimmed.slice(cut + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // The operator can pass DATABASE_URL in the environment.
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Product department setup failed.";
  console.error(message);
  console.error("Nothing was written.");
  process.exitCode = 1;
});
