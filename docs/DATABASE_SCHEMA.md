# Database Schema

PostgreSQL via Prisma. Departments, users, KPIs, courses, and results are written in the app. Sheet sync no longer applies, so those rows are not overwritten. Existing score ids and history stay. Recovery uses database backups, which replace the sheet. Copy the schema below into `prisma/schema.prisma`, then run `prisma migrate dev`. Items under "Raw SQL" must be added to the migration manually.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ───────── Enums ─────────
enum Role            { EMPLOYEE MANAGER ADMIN }
enum UserStatus      { ACTIVE INACTIVE }
enum DepartmentStatus { ACTIVE ARCHIVED }
enum KpiDirection    { HIGHER_IS_BETTER LOWER_IS_BETTER }
enum KpiFrequency    { MONTHLY QUARTERLY }
enum KpiStatus       { ACTIVE ARCHIVED }
enum ScoreStatus     { ON_TRACK AT_RISK CRITICAL }
enum CourseStatus    { DRAFT PUBLISHED ARCHIVED }
enum ContentType     { VIDEO DOCUMENT LINK }
enum AssessmentType  { QUIZ SUBMISSION }
enum AssignmentSource { KPI_AUTO MANAGER SELF }
enum AssignmentStatus {
  ASSIGNED
  IN_PROGRESS
  PENDING_REVIEW   // submission awaiting manager grading
  COMPLETED
  FAILED           // attempts exhausted without passing
  REMOVED          // removed by manager (reason required)
  CANCELLED        // cancelled automatically (employee removed)
}
enum AttemptStatus   { IN_PROGRESS SUBMITTED GRADED }
enum SyncStatus     { RUNNING SUCCESS PARTIAL FAILED }
enum SyncTrigger    { SCHEDULE MANUAL }
enum SyncIssueSeverity { ERROR WARNING }
enum NotificationType {
  ASSIGNMENT_CREATED
  ASSIGNMENT_UPDATED
  ASSIGNMENT_REMOVED
  DEADLINE_REMINDER_7D
  DEADLINE_REMINDER_1D
  ASSIGNMENT_OVERDUE
  ASSESSMENT_RESULT
  SUBMISSION_PENDING_REVIEW
  TRAINING_FAILED
  KPI_SCORE_RECORDED
  SYNC_FAILED
  ROLE_CHANGED_ALERT
  WELCOME
  GENERIC
}

// ───────── Organization ─────────
model Department {
  id        String           @id @default(cuid())
  name      String           @unique
  status    DepartmentStatus @default(ACTIVE)
  managerId String?          @unique            // department head (a User with role MANAGER)
  manager   User?    @relation("DepartmentManager", fields: [managerId], references: [id])
  users     User[]   @relation("UserDepartment")
  kpis      Kpi[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  archivedAt DateTime?
}

model User {
  id                 String     @id @default(cuid())
  name               String
  email              String     @unique            // store lowercase
  passwordHash       String?                       // null until password is set
  role               Role       @default(EMPLOYEE)
  status             UserStatus @default(ACTIVE)
  departmentId       String?
  department         Department? @relation("UserDepartment", fields: [departmentId], references: [id])
  managedDepartment  Department? @relation("DepartmentManager")
  managerId          String?
  manager            User?      @relation("Reports", fields: [managerId], references: [id])
  reports            User[]     @relation("Reports")
  jobTitle           String?
  employeeCode       String?    @unique
  // All fields above except passwordHash and emailNotifications are sheet-managed.
  emailNotifications Boolean    @default(true)     // critical notifications ignore this
  lastSeenVersion    String?                       // for the "What's new" prompt
  welcomeSentAt      DateTime?                     // null = welcome email still pending (held until an admin sends it)
  deactivatedAt      DateTime?
  createdAt          DateTime   @default(now())
  updatedAt          DateTime   @updatedAt

  scores             KpiScore[] @relation("ScoreEmployee")
  assignments        Assignment[] @relation("AssignmentUser")
  assignedByMe       Assignment[] @relation("AssignmentAssignedBy")
  notifications      Notification[]
  auditLogs          AuditLog[]
  resetTokens        PasswordResetToken[]

  @@index([departmentId])
  @@index([managerId])
  @@index([status, role])
}

model PasswordResetToken {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String   @unique
  purpose   String                       // "RESET" | "WELCOME"
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime @default(now())
  @@index([userId])
}

// ───────── KPIs (sheet-managed) ─────────
model Kpi {
  id            String       @id @default(cuid())
  departmentId  String
  department    Department   @relation(fields: [departmentId], references: [id])
  name          String
  description   String?
  unit          String
  direction     KpiDirection
  target        Decimal      @db.Decimal(14, 4)
  thresholdPct  Int          @default(80)       // achievement % below this = CRITICAL and triggers training
  frequency     KpiFrequency @default(MONTHLY)
  weight        Decimal?     @db.Decimal(5, 2)  // optional, informational in v1
  status        KpiStatus    @default(ACTIVE)
  // Assignment rule (FR-16)
  ruleConsecutiveCycles Int  @default(1)        // N consecutive cycles below threshold
  ruleDeadlineDays      Int  @default(30)
  ruleMandatory         Boolean @default(true)
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt
  archivedAt    DateTime?

  courses       KpiCourseMapping[]
  exclusions    KpiExclusion[]
  scores        KpiScore[]
  impacts       ImpactRecord[]
  assignments   Assignment[]   @relation("AssignmentKpi")

  @@unique([departmentId, name])
  @@index([departmentId, status])
}

model KpiExclusion {
  id     String @id @default(cuid())
  kpiId  String
  kpi    Kpi    @relation(fields: [kpiId], references: [id], onDelete: Cascade)
  userId String
  reason String?
  @@unique([kpiId, userId])
}

model KpiAssignment {
  id             String   @id @default(cuid())
  kpiId          String
  userId         String
  personalTarget Decimal  @db.Decimal(14, 4)
  status         String   // ACTIVE | ENDED
  assignedById   String?
  endedAt        DateTime?
  @@unique([kpiId, userId])
}

// Unconfirmed raw results. Drafts do not score or assign until confirmed.
model KpiResultDraft {
  id           String   @id @default(cuid())
  kpiId        String
  userId       String
  departmentId String
  cycleKey     String
  value        Decimal  @db.Decimal(14, 4)
  note         String?
  enteredById  String
  @@unique([kpiId, userId, cycleKey])
}

// Confirmed raw result. The app calculates achievement and status.
model KpiScore {
  id               String      @id @default(cuid())
  kpiId            String
  kpi              Kpi         @relation(fields: [kpiId], references: [id])
  userId           String
  user             User        @relation("ScoreEmployee", fields: [userId], references: [id])
  departmentId     String                         // department at time of scoring (FR-2d)
  cycleKey         String                         // "2026-12" (monthly) or "2026-Q4" (quarterly)
  cycleStart       DateTime
  cycleEnd         DateTime
  value            Decimal     @db.Decimal(14, 4)   // raw result entered in the app or synced from the sheet
  targetAtTime     Decimal     @db.Decimal(14, 4)
  thresholdAtTime  Int
  directionAtTime  KpiDirection
  achievementPct   Decimal     @db.Decimal(7, 2)
  status           ScoreStatus
  note             String?                         // employee-visible score reason; earlier reasons may still live on SCORE_CORRECTED
  syncRunId        String?                         // sync run that last created/changed this score
  syncRun          SyncRun?    @relation(fields: [syncRunId], references: [id])
  createdAt        DateTime    @default(now())
  updatedAt        DateTime    @updatedAt

  triggered        Assignment[] @relation("AssignmentTriggerScore")

  @@unique([kpiId, userId, cycleKey])
  @@index([userId, cycleStart])
  @@index([kpiId, cycleKey])
  @@index([departmentId, cycleKey])
}

// ───────── Courses ─────────
model Course {
  id              String       @id @default(cuid())
  courseCode      String       @unique              // key used by the sheet, e.g. "CS-101"
  title           String
  description     String?
  category        String
  skillTags       String[]
  durationMinutes Int?
  status          CourseStatus @default(DRAFT)
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt

  contents        CourseContent[]
  assessment      Assessment?
  kpiMappings     KpiCourseMapping[]
  assignments     Assignment[]

  @@index([status, category])
}

model CourseContent {
  id        String      @id @default(cuid())
  courseId  String
  course    Course      @relation(fields: [courseId], references: [id], onDelete: Cascade)
  type      ContentType
  title     String
  url       String                       // link from the sheet (YouTube, Drive, PDF URL ...)
  position  Int         @default(0)
  active    Boolean     @default(true)   // false when deactivated; the content id stays so viewed marks survive reordering
  progress  ContentProgress[]
  @@unique([courseId, position])
}

model Assessment {
  id               String         @id @default(cuid())
  courseId         String         @unique
  course           Course         @relation(fields: [courseId], references: [id], onDelete: Cascade)
  type             AssessmentType
  instructions     String?
  maxAttempts      Int            @default(3)
  timeLimitMinutes Int?
  questions        Question[]
}

model Question {
  id             String     @id @default(cuid())
  assessmentId   String
  assessment     Assessment @relation(fields: [assessmentId], references: [id], onDelete: Cascade)
  questionNo     Int                       // key from the sheet
  active         Boolean    @default(true)  // false when the row disappears from the sheet
  text           String
  options        Json                      // [{ "id": "a", "text": "..." }, ...]
  correctOptionId String                   // single correct option in v1
  points         Int        @default(1)
  position       Int        @default(0)
  @@unique([assessmentId, questionNo])
  @@index([assessmentId, position])
}

model KpiCourseMapping {
  id       String @id @default(cuid())
  kpiId    String
  kpi      Kpi    @relation(fields: [kpiId], references: [id], onDelete: Cascade)
  courseId String
  course   Course @relation(fields: [courseId], references: [id])
  @@unique([kpiId, courseId])
}

// ───────── Assignments ─────────
model Assignment {
  id               String           @id @default(cuid())
  userId           String
  user             User             @relation("AssignmentUser", fields: [userId], references: [id])
  courseId         String
  course           Course           @relation(fields: [courseId], references: [id])
  source           AssignmentSource
  triggeringKpiId  String?
  triggeringKpi    Kpi?             @relation("AssignmentKpi", fields: [triggeringKpiId], references: [id])
  triggeringScoreId String?
  triggeringScore  KpiScore?        @relation("AssignmentTriggerScore", fields: [triggeringScoreId], references: [id])
  assignedById     String?                                // null for KPI_AUTO and SELF
  assignedBy       User?            @relation("AssignmentAssignedBy", fields: [assignedById], references: [id])
  deadline         DateTime?
  mandatory        Boolean          @default(true)
  status           AssignmentStatus @default(ASSIGNED)
  attemptsUsed     Int              @default(0)
  attemptsBonus    Int              @default(0)           // added when manager resets attempts
  bestScorePct     Decimal?         @db.Decimal(5, 2)
  startedAt        DateTime?
  completedAt      DateTime?
  removedReason    String?
  removedAt        DateTime?
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  attempts         AssessmentAttempt[]
  progress         ContentProgress[]
  impact           ImpactRecord?

  @@index([userId, status])
  @@index([courseId])
  @@index([deadline])
  @@index([triggeringKpiId])
  // Unique "one active assignment per user+course" is enforced with a partial unique index (see Raw SQL).
  // Idempotency for auto-assign: one auto assignment per (score, course).
  @@unique([triggeringScoreId, courseId])
}

model ContentProgress {
  id           String        @id @default(cuid())
  assignmentId String
  assignment   Assignment    @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  contentId    String
  content      CourseContent @relation(fields: [contentId], references: [id], onDelete: Cascade)
  viewedAt     DateTime      @default(now())
  @@unique([assignmentId, contentId])
}

model AssessmentAttempt {
  id             String        @id @default(cuid())
  assignmentId   String
  assignment     Assignment    @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  attemptNo      Int
  passPctAtStart Int                            // pass mark when the attempt started; later setting changes don't affect it
  status         AttemptStatus @default(IN_PROGRESS)
  startedAt      DateTime      @default(now())
  submittedAt    DateTime?
  questionIds    Json?                          // snapshot of question ids served in this attempt
  answers        Json?                          // quiz: { questionId: optionId }
  submissionText String?
  submissionFileKey String?
  submissionFileName String?
  scorePct       Decimal?      @db.Decimal(5, 2)
  passed         Boolean?
  reviewedById   String?
  reviewedAt     DateTime?
  reviewFeedback String?
  @@unique([assignmentId, attemptNo])
  @@index([status])
}

// ───────── Impact ─────────
model ImpactRecord {
  id                 String   @id @default(cuid())
  assignmentId       String   @unique
  assignment         Assignment @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  kpiId              String
  kpi                Kpi      @relation(fields: [kpiId], references: [id])
  userId             String
  baselineScoreId    String
  baselineAchievementPct Decimal @db.Decimal(7, 2)
  completedAt        DateTime
  after1ScoreId      String?
  after1AchievementPct Decimal? @db.Decimal(7, 2)
  after2ScoreId      String?
  after2AchievementPct Decimal? @db.Decimal(7, 2)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
  @@index([kpiId])
  @@index([userId])
}

// ───────── System ─────────
model Notification {
  id         String           @id @default(cuid())
  userId     String
  user       User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  type       NotificationType
  title      String
  body       String
  link       String?
  dedupeKey  String?          @unique          // e.g. "REMINDER_7D:{assignmentId}:{deadlineISO}"
  readAt     DateTime?
  emailSentAt DateTime?
  emailError String?
  createdAt  DateTime         @default(now())
  @@index([userId, readAt, createdAt])
}

model AuditLog {
  id         String   @id @default(cuid())
  actorId    String?
  actor      User?    @relation(fields: [actorId], references: [id])
  action     String                              // e.g. "SCORE_EDITED", "ASSIGNMENT_REMOVED"
  entityType String
  entityId   String
  before     Json?
  after      Json?
  reason     String?
  createdAt  DateTime @default(now())
  @@index([entityType, entityId])
  @@index([actorId, createdAt])
  @@index([action, createdAt])
}

model SyncRun {
  id          String      @id @default(cuid())
  trigger     SyncTrigger
  triggeredById String?
  status      SyncStatus  @default(RUNNING)
  force       Boolean     @default(false)
  startedAt   DateTime    @default(now())
  finishedAt  DateTime?
  summary     Json?                         // per-tab counts + missingFromSheet
  issues      SyncIssue[]
  scores      KpiScore[]
  @@index([startedAt])
}

model SyncIssue {
  id         String   @id @default(cuid())
  syncRunId  String
  syncRun    SyncRun  @relation(fields: [syncRunId], references: [id], onDelete: Cascade)
  severity   SyncIssueSeverity @default(ERROR)
  tab        String
  rowNumber  Int?
  rowKey     String?
  code       String                         // see SHEET_SYNC.md section 5
  message    String
  @@index([syncRunId])
}

model Setting {
  key       String   @id
  value     Json
  updatedAt DateTime @updatedAt
}
```

## Raw SQL to add to the first migration

```sql
-- One ACTIVE assignment per user + course (FR-18: no duplicates)
CREATE UNIQUE INDEX assignment_one_active_per_user_course
ON "Assignment" ("userId", "courseId")
WHERE status IN ('ASSIGNED', 'IN_PROGRESS', 'PENDING_REVIEW');

-- A department head must be a manager
-- (enforced in service layer; no DB constraint)
```

## Settings keys (table `Setting`, defaults in code)

| Key | Default | Meaning |
|---|---|---|
| `passPct` | 70 | Organization-wide assessment pass mark (FR-28) |
| `overloadWarnAt` | 5 | Warn manager when active trainings > this (FR-20a) |
| `defaultDeadlineDays` | 30 | Default when the KPI row leaves `deadlineDays` empty |
| `timezone` | `Asia/Kolkata` | Cycle boundaries, deadlines, cron time |
| `welcomeEmailsMode` | `HOLD` | `HOLD` = welcome emails wait for an admin to send them; `AUTO` = send right after a user is created |
| `welcomeEmailsPerMinute` | 20 | Throttle for sending welcome emails |
| `reminderDays` | `[7, 1]` | Days before deadline for reminders |

Existing `syncIntervalMinutes` and `syncMassDeactivationPct` rows may remain in `Setting`. The app no longer reads or lists them.

## Modelling notes

- **Active assignment** = status in `ASSIGNED`, `IN_PROGRESS`, `PENDING_REVIEW`. **Overdue is derived**, not stored: `deadline < now AND status IN (ASSIGNED, IN_PROGRESS)`.
- Score rows snapshot `target`, `threshold`, `direction`, `departmentId` at the time the score is first synced. Later KPI changes never rewrite history (FR-7, FR-2d).
- `Department`, `User`, `Kpi`, `KpiExclusion`, `KpiCourseMapping`, `Course`, `CourseContent`, `Assessment`, `Question`, `KpiScore`, and `KpiResultDraft` are written by app services. Sheet sync code is removed. Existing `SyncRun` and `SyncIssue` rows stay as history. Tables and columns are not dropped.
- Employees set `INACTIVE` stay in the DB; all history is retained (FR-2b). The app never hard-deletes those records.
- An admin may hard-delete a course only when it has no started assignments. That delete removes the course, content, assessment, questions, KPI links, untouched assignments, and notifications that point at those assignments. Audit rows stay.
- Total attempts allowed = `Assessment.maxAttempts + Assignment.attemptsBonus`.

## Seed and dev data

- Settings defaults.
- **Dev/test data is written directly:** `prisma/seed.ts` creates the fixture departments, users, KPIs, and courses. Use a known dev password for seeded users (dev only).
- Fixture contents: 7 placeholder departments (Sales, Marketing, Customer Support, Engineering, HR, Finance, Operations), 1 admin, 1 manager per department, ~3 employees each, 4 to 6 KPIs per department, 8 to 10 courses (quiz and submission types) linked to KPIs, and Actuals for the last 4 cycles with a mix of ON_TRACK / AT_RISK / CRITICAL results and one employee who ends up with 6+ active trainings (to test the overload warning).
