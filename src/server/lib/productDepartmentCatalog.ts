/**
 * Product department catalogue from the 2027 scorecard.
 * Percent targets are stored the way the app already stores percents: 95 means 95%, not 0.95.
 * Rutvi's builds KPI is stored as the on-time rate 95, not as a build count.
 */

export const PRODUCT_DEPARTMENT_NAME = "Product";

export const PRODUCT_THRESHOLD_PCT = 80;

/** Interactive apply transaction. Remote databases need more than Prisma's 5s default. */
export const PRODUCT_APPLY_TIMEOUT_MS = 120_000;
export const PRODUCT_APPLY_MAX_WAIT_MS = 20_000;

export type ProductPersonKey = "sabir" | "pavitra" | "shivam" | "rutvi";

export type ProductPerson = {
  key: ProductPersonKey;
  name: string;
  email: string;
  role: "MANAGER" | "EMPLOYEE";
  jobTitle: string;
};

export type ProductKpi = {
  name: string;
  description: string;
  unit: string;
  target: number;
  weight: number | null;
  owners: ProductPersonKey[] | "shared";
};

export const PRODUCT_PEOPLE: ProductPerson[] = [
  {
    key: "sabir",
    name: "Sabir",
    email: "skjk578@gmail.com",
    role: "MANAGER",
    jobTitle: "Product Manager",
  },
  {
    key: "pavitra",
    name: "Pavitra",
    email: "pavitra@example.com",
    role: "EMPLOYEE",
    jobTitle: "Associate Product Manager",
  },
  {
    key: "shivam",
    name: "Shivam",
    email: "shivam@example.com",
    role: "EMPLOYEE",
    jobTitle: "Associate Product Manager",
  },
  {
    key: "rutvi",
    name: "Rutvi",
    email: "rutvi@example.com",
    role: "EMPLOYEE",
    jobTitle: "Junior Product Associate",
  },
];

/** Sheet fractions such as 0.95 become 95. A stored 1 becomes 100. */
export function sheetPercentToApp(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Percent target must be greater than 0");
  }
  return value <= 1 ? value * 100 : value;
}

export const PRODUCT_KPIS: ProductKpi[] = [
  {
    name: "New product milestone reached (2 launches a year)",
    description:
      "Milestones: Q1 AI receptionist in pilot with 1 clinic. Q2 AI receptionist launched. Q3 second product chosen and prototype tested with 3 doctors or clinic managers. Q4 second product launched. Each month enter how complete the milestone is.",
    unit: "%",
    target: sheetPercentToApp(1),
    weight: null,
    owners: "shared",
  },
  {
    name: "Client satisfaction with work and guidance (based on clients' responses)",
    description:
      "Ask every product buyer and supported client to rate HMA's work and guidance from 1 to 5. Share rated 4 or 5. Counts once there are 5 ratings in the quarter, or 2 in a month.",
    unit: "%",
    target: sheetPercentToApp(0.95),
    weight: null,
    owners: "shared",
  },
  {
    name: "Product revenue (AED)",
    description:
      "Direct product sales, product upsells to clients and active PNS subscriptions. Tool costs, SEO and ads retainers are not counted. Enter each month's revenue.",
    unit: "AED",
    target: 5000,
    weight: 0.25,
    owners: ["sabir"],
  },
  {
    name: "New paying/free customers added",
    description:
      "New customers of any paid or free product (for example a free bundle or free CRM download). Count each customer once in the year.",
    unit: "count",
    target: 5,
    weight: 0.25,
    owners: ["sabir"],
  },
  {
    name: "Active Product subscriptions at quarter end",
    description:
      "Clients paying a monthly product fee on the last day of the month. The quarter uses the last month.",
    unit: "count",
    target: 3,
    weight: 0.2,
    owners: ["sabir"],
  },
  {
    name: "Free tools launched",
    description:
      "New tools live on the free tools page, tested on mobile and desktop, and promoted at least once.",
    unit: "count",
    target: 2,
    weight: 0.25,
    owners: ["pavitra"],
  },
  {
    name: "Traffic from free tools and product campaigns",
    description:
      "Doctors, clinics or clinic staff who leave contact details through a free tool, product page or product ad.",
    unit: "count",
    target: 50,
    weight: 0.2,
    owners: ["pavitra"],
  },
  {
    name: "Marketing and ads tasks finished on time",
    description: "Tasks finished by the agreed date, divided by all tasks due.",
    unit: "%",
    target: sheetPercentToApp(0.85),
    weight: 0.2,
    owners: ["pavitra"],
  },
  {
    name: "All newsletter projects managed and executed within timelines",
    description:
      "Newsletter projects (product newsletters and email campaigns) planned, approved and sent by their agreed date, divided by all newsletter projects due that month.",
    unit: "%",
    target: sheetPercentToApp(0.85),
    weight: 0.25,
    owners: ["pavitra"],
  },
  {
    name: "Client product integrations test verified and active",
    description:
      "Test each client product integration once a week. Integrations that pass the test and are active, divided by all integrations tested.",
    unit: "%",
    target: sheetPercentToApp(0.9),
    weight: 0.25,
    owners: ["shivam"],
  },
  {
    name: "Integration issues resolved on time",
    description: "Due in 2 working days, or 5 if the tool's own support team has to fix it.",
    unit: "%",
    target: sheetPercentToApp(0.8),
    weight: 0.25,
    owners: ["shivam"],
  },
  {
    name: "Tool costs kept within budget, with no missing invoices or extra payments",
    description:
      "Tool payments that are within the agreed budget, have an invoice and include no duplicate or unneeded charge, divided by all tool payments in the period.",
    unit: "%",
    target: sheetPercentToApp(0.9),
    weight: 0.15,
    owners: ["shivam"],
  },
  {
    name: "Monthly tool cost report for client products and HMA products, complete and on time",
    description:
      "One report a month by the 5th, listing every tool cost, split by client product and HMA product. Each month enter 100% if complete and on time, 90% if complete but up to 3 days late, 50% if tools are missing, 0% if not sent.",
    unit: "%",
    target: sheetPercentToApp(0.9),
    weight: 0.1,
    owners: ["shivam"],
  },
  {
    name: "New product integrations delivered by the final deadline",
    description:
      "Integrations for new products delivered by their final deadline, divided by all due that month. Replaces the shared on-time orders KPI for Shivam only.",
    unit: "%",
    target: sheetPercentToApp(0.85),
    weight: 0.15,
    owners: ["shivam"],
  },
  {
    name: "Weekly audit accuracy rate (no critical error, issue or product buyer detail missed)",
    description:
      "Accurate weekly audits divided by all audits due. An audit is not accurate if someone later finds a critical error, issue or missing product buyer detail that it should have caught. A skipped audit also counts as not accurate.",
    unit: "%",
    target: sheetPercentToApp(0.9),
    weight: 0.3,
    owners: ["rutvi"],
  },
  {
    name: "Client requests and problems closed on time",
    description: "Due in 3 working days, or by a date agreed with the client for bigger requests.",
    unit: "%",
    target: sheetPercentToApp(0.8),
    weight: 0.3,
    owners: ["rutvi"],
  },
  {
    name: "New product or feature builds approved and deployed by the deadline",
    description:
      "On-time rate for new product or feature builds approved after Shivam's test and live by the agreed deadline. Stored as 95, the same percent scale as the other rate KPIs. The scorecard target was 0.95.",
    unit: "%",
    target: sheetPercentToApp(0.95),
    weight: 0.3,
    owners: ["rutvi"],
  },
];

export function kpiAppliesTo(kpi: ProductKpi, person: ProductPersonKey): boolean {
  return kpi.owners === "shared" || kpi.owners.includes(person);
}

export function plannedExclusions(): { kpiName: string; person: ProductPersonKey }[] {
  const rows: { kpiName: string; person: ProductPersonKey }[] = [];
  for (const kpi of PRODUCT_KPIS) {
    for (const person of PRODUCT_PEOPLE) {
      if (!kpiAppliesTo(kpi, person.key)) {
        rows.push({ kpiName: kpi.name, person: person.key });
      }
    }
  }
  return rows;
}

export function plannedAssignments(): { kpiName: string; person: ProductPersonKey; personalTarget: number }[] {
  const rows: { kpiName: string; person: ProductPersonKey; personalTarget: number }[] = [];
  for (const kpi of PRODUCT_KPIS) {
    for (const person of PRODUCT_PEOPLE) {
      if (kpiAppliesTo(kpi, person.key)) {
        rows.push({ kpiName: kpi.name, person: person.key, personalTarget: kpi.target });
      }
    }
  }
  return rows;
}

export type ScriptArgs = {
  apply: boolean;
  actorEmail: string | null;
};

export function parseProductScriptArgs(argv: string[]): ScriptArgs {
  let apply = false;
  let actorEmail: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") {
      apply = true;
      continue;
    }
    if (arg === "--actor-email") {
      actorEmail = argv[i + 1]?.trim().toLowerCase() || null;
      i += 1;
      continue;
    }
    if (arg.startsWith("--actor-email=")) {
      actorEmail = arg.slice("--actor-email=".length).trim().toLowerCase() || null;
      continue;
    }
    if (arg === "--dry-run") {
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return { apply, actorEmail };
}
