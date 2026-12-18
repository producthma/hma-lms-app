import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

import { settingDefaults, settingKeys } from "../src/server/lib/settings";
import { MemorySheetReader } from "../src/server/services/sheetSync/memorySheetReader";
import { runSync } from "../src/server/services/sheetSync/runSync";

/**
 * Dev seed runs a fixture sheet through the real sync.
 * Accounts that should be able to sign in then get DevPassword1.
 * sales.pending@example.com stays without a password.
 */
const DEV_PASSWORD = "DevPassword1";

const prisma = new PrismaClient();

const fixture = {
  Departments: [
    ["name", "managerEmail"],
    ["Sales", "sales.manager@example.com"],
    ["Engineering", "eng.manager@example.com"],
  ],
  Users: [
    ["email", "name", "role", "department", "managerEmail", "jobTitle", "employeeCode", "status"],
    ["admin@example.com", "Avery Admin", "ADMIN", "", "", "", "A1", "ACTIVE"],
    ["sales.manager@example.com", "Sam Sales", "MANAGER", "Sales", "", "Manager", "S1", "ACTIVE"],
    ["eng.manager@example.com", "Eden Engineering", "MANAGER", "Engineering", "", "Manager", "E1", "ACTIVE"],
    ["sales.employee@example.com", "Riley Sales", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S2", "ACTIVE"],
    ["sales.pending@example.com", "Parker Pending", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S3", "ACTIVE"],
    ["eng.employee@example.com", "Jordan Engineering", "EMPLOYEE", "Engineering", "eng.manager@example.com", "", "E2", "ACTIVE"],
    ["former.employee@example.com", "Frankie Former", "EMPLOYEE", "Sales", "sales.manager@example.com", "", "S4", "INACTIVE"],
  ],
  KPIs: [
    ["department", "kpiName", "unit", "direction", "target", "thresholdPct", "frequency", "status"],
    ["Sales", "Calls", "count", "HIGHER_IS_BETTER", "100", "80", "MONTHLY", "ACTIVE"],
  ],
  Courses: [
    ["courseCode", "title", "description", "category", "skillTags", "durationMinutes", "status", "assessmentType", "assessmentInstructions", "maxAttempts", "timeLimitMinutes"],
    ["CS-101", "Objection handling", "How to answer a price objection.", "Sales", "closing;objections", "45", "PUBLISHED", "QUIZ", "", "3", ""],
    ["CS-102", "Discovery calls", "Write a discovery summary.", "Sales", "discovery", "30", "PUBLISHED", "SUBMISSION", "Submit a call summary.", "3", ""],
    ["CS-103", "Coaching notes", "Still being written.", "Sales", "coaching", "20", "DRAFT", "QUIZ", "", "3", ""],
    ["CS-104", "Old playbook", "Kept for people already enrolled.", "Sales", "playbook", "15", "ARCHIVED", "QUIZ", "", "3", ""],
    ["CS-105", "Product demo", "Watch the launch film.", "Product", "demo", "12", "PUBLISHED", "SUBMISSION", "Describe the demo.", "3", ""],
    ["CS-106", "Drive policy", "Read the shared policy.", "Compliance", "policy", "10", "PUBLISHED", "SUBMISSION", "Confirm you read it.", "3", ""],
    ["CS-107", "Field article", "Open the article.", "Product", "research", "8", "PUBLISHED", "SUBMISSION", "Note one idea.", "3", ""],
    ["CS-108", "Pricing quiz", "Check pricing rules.", "Sales", "pricing", "20", "PUBLISHED", "QUIZ", "", "3", "15"],
    ["CS-109", "Pipeline basics 🚀", "A short start.", "Onboarding", "pipeline", "0", "PUBLISHED", "SUBMISSION", "List your pipeline.", "3", ""],
    ["CS-110", "Unfinished course", "Published in the sheet without content.", "Sales", "", "", "PUBLISHED", "QUIZ", "", "3", ""],
  ],
  CourseContent: [
    ["courseCode", "position", "type", "title", "url"],
    ["CS-101", "1", "VIDEO", "Opening", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["CS-102", "1", "DOCUMENT", "Call notes template", "https://example.com/discovery.pdf"],
    ["CS-104", "1", "LINK", "Archived notes", "https://example.com/old"],
    ["CS-105", "1", "VIDEO", "Launch film", "https://youtu.be/dQw4w9WgXcQ"],
    ["CS-106", "1", "DOCUMENT", "Policy", "https://drive.google.com/file/d/policy123/view"],
    ["CS-107", "1", "LINK", "Article", "https://example.com/article"],
    ["CS-108", "1", "DOCUMENT", "Price list", "https://example.com/prices.pdf"],
    ["CS-109", "1", "LINK", "Pipeline checklist", "https://example.com/pipeline"],
  ],
  QuizQuestions: [
    ["courseCode", "questionNo", "question", "optionA", "optionB", "optionC", "correctOption", "points"],
    ["CS-101", "1", "What comes first?", "Listen", "Discount", "Leave", "A", "1"],
    ["CS-104", "1", "Where is the old playbook?", "Archive", "Inbox", "", "A", "1"],
    ["CS-108", "1", "A discount needs what?", "Approval", "Nothing", "", "A", "1"],
  ],
  KpiCourseLinks: [
    ["department", "kpiName", "courseCode"],
    ["Sales", "Calls", "CS-101"],
    ["Sales", "Calls", "CS-108"],
  ],
};

async function main(): Promise<void> {
  for (const key of settingKeys) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: settingDefaults[key] },
    });
  }

  await runSync({
    trigger: "MANUAL",
    reader: new MemorySheetReader(fixture),
    force: true,
  });

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 12);
  await prisma.user.updateMany({
    where: { email: { not: "sales.pending@example.com" } },
    data: { passwordHash, welcomeSentAt: new Date() },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
