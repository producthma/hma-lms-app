/**
 * Create the Product department, its four people, 17 monthly KPIs, and exclusions.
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
  PRODUCT_DEPARTMENT_NAME,
  PRODUCT_KPIS,
  PRODUCT_PEOPLE,
  PRODUCT_THRESHOLD_PCT,
  parseProductScriptArgs,
  plannedExclusions,
  type ProductPersonKey,
} from "../src/server/lib/productDepartmentCatalog";

loadEnvFile(".env");

type Action = "create" | "skip" | "blocked";

type Line = {
  action: Action;
  text: string;
};

async function main(): Promise<void> {
  const args = parseProductScriptArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const prisma = new PrismaClient();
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
    await applyPlan(prisma, plan);
    const after = await buildPlan(prisma, args.actorEmail, true);
    console.log("");
    console.log("Wrote the missing Product records. Existing rows were left unchanged.");
    printCounts("After write", after);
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
    exclusions: { kpiName: string; person: ProductPersonKey }[];
    head: boolean;
  };
};

async function buildPlan(
  prisma: PrismaClient,
  actorEmail: string | null,
  apply: boolean,
): Promise<Plan> {
  const lines: Line[] = [];
  const blocked: string[] = [];
  const creates: Plan["creates"] = {
    department: false,
    users: [],
    kpis: [],
    exclusions: [],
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

  const existingExclusions =
    department && existingKpis.length > 0
      ? await prisma.kpiExclusion.findMany({
          where: { kpiId: { in: existingKpis.map((kpi) => kpi.id) } },
          select: { kpiId: true, userId: true },
        })
      : [];
  const exclusionKeys = new Set(existingExclusions.map((row) => `${row.kpiId}:${row.userId}`));
  for (const row of plannedExclusions()) {
    const person = PRODUCT_PEOPLE.find((item) => item.key === row.person);
    const user = person ? usersByEmail.get(person.email) : undefined;
    const kpi = kpiByName.get(row.kpiName.toLowerCase());
    if (kpi && user && exclusionKeys.has(`${kpi.id}:${user.id}`)) {
      continue;
    }
    creates.exclusions.push(row);
  }
  lines.push({
    action: creates.exclusions.length > 0 ? "create" : "skip",
    text: `Exclusions to add: ${creates.exclusions.length} of ${plannedExclusions().length}`,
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

async function applyPlan(prisma: PrismaClient, plan: Plan): Promise<void> {
  if (!plan.actorId) {
    throw new Error("Apply needs an active admin actor.");
  }
  const actorId = plan.actorId;

  await prisma.$transaction(async (tx) => {
    let departmentId = plan.departmentId;
    if (plan.creates.department) {
      const saved = await tx.department.create({
        data: { name: PRODUCT_DEPARTMENT_NAME, status: "ACTIVE" },
      });
      departmentId = saved.id;
      await tx.auditLog.create({
        data: {
          actorId,
          action: "DEPARTMENT_CREATED",
          entityType: "Department",
          entityId: saved.id,
          after: { name: saved.name, managerId: null, status: saved.status },
        },
      });
    }
    if (!departmentId) {
      throw new Error("Product department is missing.");
    }

    const sabir = PRODUCT_PEOPLE.find((person) => person.key === "sabir");
    if (!sabir) {
      throw new Error("Sabir is missing from the catalogue.");
    }

    const userIds = new Map<ProductPersonKey, string>();
    for (const person of PRODUCT_PEOPLE) {
      const existing = await tx.user.findUnique({
        where: { email: person.email },
        select: { id: true },
      });
      if (existing) {
        userIds.set(person.key, existing.id);
        continue;
      }
      const managerId = person.role === "EMPLOYEE" ? userIds.get("sabir") : null;
      if (person.role === "EMPLOYEE" && !managerId) {
        throw new Error("Sabir must exist before employees are created.");
      }
      const saved = await tx.user.create({
        data: {
          name: person.name,
          email: person.email,
          role: person.role,
          status: "ACTIVE",
          departmentId,
          managerId,
          jobTitle: person.jobTitle,
          passwordHash: null,
          welcomeSentAt: null,
        },
      });
      userIds.set(person.key, saved.id);
      await tx.auditLog.create({
        data: {
          actorId,
          action: "USER_CREATED",
          entityType: "User",
          entityId: saved.id,
          after: { email: saved.email, role: saved.role },
        },
      });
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
        await tx.auditLog.create({
          data: {
            actorId,
            action: "DEPARTMENT_HEAD_CHANGED",
            entityType: "Department",
            entityId: departmentId,
            before: { managerId: null },
            after: { managerId: headId },
          },
        });
      }
    }

    const kpiIds = new Map<string, string>();
    for (const kpi of PRODUCT_KPIS) {
      const existing = await tx.kpi.findFirst({
        where: { departmentId, name: { equals: kpi.name, mode: "insensitive" } },
        select: { id: true },
      });
      if (existing) {
        kpiIds.set(kpi.name, existing.id);
        continue;
      }
      const saved = await tx.kpi.create({
        data: {
          departmentId,
          name: kpi.name,
          description: kpi.description,
          unit: kpi.unit,
          direction: "HIGHER_IS_BETTER",
          target: new Prisma.Decimal(kpi.target),
          thresholdPct: PRODUCT_THRESHOLD_PCT,
          frequency: "MONTHLY",
          weight: kpi.weight == null ? null : new Prisma.Decimal(kpi.weight),
          status: "ACTIVE",
        },
      });
      kpiIds.set(kpi.name, saved.id);
      await tx.auditLog.create({
        data: {
          actorId,
          action: "KPI_CREATED",
          entityType: "Kpi",
          entityId: saved.id,
          after: { name: saved.name, departmentId, target: kpi.target, status: saved.status },
        },
      });
    }

    for (const row of plannedExclusions()) {
      const kpiId = kpiIds.get(row.kpiName);
      const userId = userIds.get(row.person);
      if (!kpiId || !userId) {
        throw new Error("Exclusion is missing a KPI or user.");
      }
      const existing = await tx.kpiExclusion.findUnique({
        where: { kpiId_userId: { kpiId, userId } },
        select: { id: true },
      });
      if (existing) {
        continue;
      }
      await tx.kpiExclusion.create({
        data: {
          kpiId,
          userId,
          reason: "Product scorecard: this KPI belongs to another person",
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "KPI_EXCLUSION_ADDED",
          entityType: "Kpi",
          entityId: kpiId,
          after: { userId, reason: "Product scorecard: this KPI belongs to another person" },
        },
      });
    }
  });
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
    `${label}: department ${plan.creates.department ? 1 : 0}, users ${plan.creates.users.length}, KPIs ${plan.creates.kpis.length}, exclusions ${plan.creates.exclusions.length}, head ${plan.creates.head ? 1 : 0}, blocked ${plan.blocked.length}`,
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
  process.exitCode = 1;
});
