# Engineering

The engineering overview of the KPI-Linked Training & Performance Tool: how the system fits together, the main design decisions, and how we build, test, release and run it. This is the starting point for developers (and Cursor). Detail lives in the linked documents; where this file and a detail document disagree, the **detail document wins** and this file should be corrected.

## 1. System at a glance

```
                ┌────────────────────────────┐
                │  Google Sheet (master)     │  Users, Departments, KPIs, Courses,
                │  edited by HR / managers   │  CourseContent, QuizQuestions,
                └──────────────┬─────────────┘  KpiCourseLinks, KpiExclusions, Actuals
                               │ read-only (service account, Viewer)
                               ▼
┌──────────┐   every 10 min / "Sync now"   ┌───────────────────────────┐
│ Cron /   │ ────────────────────────────► │ Sync job (sheetSync)      │
│ Admin    │                               │ parse → validate → upsert │
└──────────┘                               └─────────────┬─────────────┘
                                                         │ per score, one transaction
                                  ┌──────────────────────┼───────────────────────┐
                                  ▼                      ▼                       ▼
                         Scoring (achievement,    Auto-assignment          Impact update
                         status)                  (Critical → courses)     (before/after)
                                  └──────────────────────┼───────────────────────┘
                                                         ▼
                                         ┌───────────────────────────┐
                                         │ PostgreSQL (Prisma)       │
                                         └─────────────┬─────────────┘
                                                       ▼
                    ┌──────────────────────────────────────────────────────┐
                    │ Next.js app: API routes (thin) → services → policies │
                    │ Employee / Manager / Admin UI, notifications, cron   │
                    └──────────────────────────────────────────────────────┘
                              │ email (SMTP)             │ submission files
                              ▼                          ▼
                         Employees' inboxes      StorageProvider (local / S3)
```

**One-sentence flow:** sheet → sync → score calculated → below threshold → courses auto-assigned → employee learns and passes an assessment → KPI before/after is measured → dashboards show it.

## 2. Technology

| Concern | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript (strict) |
| Database | PostgreSQL + Prisma |
| Auth | NextAuth credentials (bcrypt), JWT sessions, status checked on every request |
| Validation | Zod (shared client/server) |
| UI | Tailwind + shadcn/ui, Recharts, TanStack Query, React Hook Form |
| Google Sheets | `googleapis`, readonly scope, behind a `SheetReader` interface |
| Email | Nodemailer (SMTP) behind a `Mailer` interface |
| Files | `StorageProvider` (local dev, S3-compatible prod), submission files only |
| Scheduling | Platform cron calling `/api/cron/sync` (10 min) and `/api/cron/daily` (08:00 IST) |
| Tests | Vitest (unit/integration), Playwright (e2e) |

No technology constraints were given; these are defaults chosen for a small internal tool (about 105 users) that is easy to deploy and maintain. Details: `ARCHITECTURE.md`.

## 3. Module map

| Module | Responsibility | Spec |
|---|---|---|
| `sheetSync` | Read sheet, validate rows, upsert master data, produce issues | `SHEET_SYNC.md` |
| `scoring` / `cycles` | Pure functions: achievement %, status, cycle keys | `BUSINESS_RULES.md` §1–2 |
| `score.service` | Create/update scores with snapshots (called by sync only) | `BUSINESS_RULES.md` §4 |
| `autoAssign.service` | Turn Critical scores into assignments, no duplicates | `BUSINESS_RULES.md` §5 |
| `assignment.service` | Manual assign, self-enrol, edit, remove, overdue logic | `BUSINESS_RULES.md` §5, §7 |
| `assessment.service` | Quiz and submission attempts, grading, limits | `BUSINESS_RULES.md` §7 |
| `impact.service` | Before/after KPI measurement | `BUSINESS_RULES.md` §9 |
| `notification.service` | In-app and email notifications, dedupe | `BUSINESS_RULES.md` §10 |
| `dashboard.service` / `report.service` | Metrics and exports | `BUSINESS_RULES.md` §11 |
| `policies` | Authorization for every read and write | `BUSINESS_RULES.md` §12 |
| `audit.service` | Audit trail | `BUSINESS_RULES.md` §13 |

## 4. Key design decisions

| # | Decision | Why |
|---|---|---|
| D1 | The app is the master after the 2026-12-29 cutover; sheet sync no longer applies | In-app writes are live, and the next sync must not overwrite them |
| D2 | Nobody enters scores; the app calculates them from raw results | Consistent, auditable, no manual errors in calculation |
| D3 | Only Critical results trigger training; all mapped courses assigned, no cap | Simple, predictable; overload visible via warning |
| D4 | Business logic only in services; handlers are thin; policies authorize | Testability and consistent security |
| D5 | Scores snapshot target, threshold, direction and department | Past results never change when KPIs change |
| D6 | Soft removal only (INACTIVE); sync never hard-deletes | Preserve history; protect against accidental row deletion |
| D7 | Idempotent sync and cron, with DB-level uniqueness | Safe to repeat, overlap or retry |
| D8 | Course content is links; only submission files are uploaded | No media hosting; simpler and cheaper |
| D9 | Attempts snapshot questions and pass mark; answers autosaved server-side | In-flight work survives sheet/setting changes and deploys |
| D10 | Expand-and-contract migrations, staging first, rollback ready | Safe changes on live data |

Full log with dates: `DECISIONS.md`.

## 5. Data model (summary)

- **Sheet-managed (written only by sync):** Department, User, Kpi, KpiExclusion, KpiCourseMapping, Course, CourseContent, Assessment, Question, KpiScore.
- **App-owned (never overwritten by sync):** Assignment, ContentProgress, AssessmentAttempt, ImpactRecord, Notification, AuditLog, PasswordResetToken, SyncRun, SyncIssue, Setting.
- **Hard constraints in the database:** unique `(kpiId, userId, cycleKey)` per score; one *active* assignment per user + course (partial unique index); one auto-assignment per `(triggeringScoreId, courseId)`; unique natural keys (email, courseCode, department name, KPI per department, question per course).

Full schema: `DATABASE_SCHEMA.md`.

## 6. Core algorithms (short form)

1. **Score:** higher-is-better `value / target × 100`; lower-is-better `target / value × 100`; cap 200%. On track ≥ 100; At risk between threshold and 100; Critical below threshold.
2. **Auto-assign:** after a score is created or changed, if the employee's latest score for that KPI is Critical for N consecutive cycles and the KPI is active/not excluded/employee active, assign every PUBLISHED mapped course that isn't already active.
3. **Assessment:** content must be viewed to unlock; quiz auto-graded against the pass mark stored at attempt start; submissions graded by the manager; pass completes the course; no attempts left → FAILED, manager can reset.
4. **Impact:** on completion store the baseline score; fill in the next two later scores; delta in percentage points.

Authoritative rules: `BUSINESS_RULES.md`.

## 7. Security and privacy

- Authorization checked in the service layer for every operation; managers scoped to their team (`managerId`), employees to themselves.
- Passwords hashed (bcrypt); reset tokens hashed, single-use, expiring; no user enumeration.
- Google service account has **Viewer / readonly** access only; secrets kept in a secret store.
- KPI results are sensitive: only the employee, their manager and admins can see them.
- Files private, served through an authenticated endpoint; input and uploads validated.
- Audit log for sync runs, score changes, assignment edits, role changes and settings.
- **Sheet permissions are part of security:** whoever can edit the `Users` tab can change roles; whoever can edit `Actuals` can change results. Permissions: `Users`, `Departments`, `Actuals` and the course tabs are editable by HR only (protected ranges for managers on their own KPI rows); every role change alerts all admins (`SHEET_SYNC.md` §9).

## 8. Performance and reliability targets

- Dashboards under 3 seconds for up to 200 users (indexed queries, SQL aggregation, no N+1).
- A sync of the full sheet (about 7,000 result rows a year plus master data) completes well within one interval.
- Sync, cron and notifications are idempotent; email failure never rolls back business actions.
- Daily backups with tested restore; `/api/health` for uptime monitoring.

## 9. Observability and operations

- **Admin Sync page:** last run, status, per-tab counts, issues with row numbers, CSV download; banner when stale or failing.
- Structured logs, error tracking (e.g. Sentry), uptime check on `/api/health`, alerts for failed sync and missed daily job.
- Runbooks: `SHEET_RUNBOOK.md` (sheet maintainers), `DEPLOYMENT.md`, `INCIDENTS.md` (created in Phase 10).

## 10. Environments, release and change management

- Environments: local, **staging** (with a separate test sheet and no real emails), production.
- Flow: branch → pull request → CI → merge → auto-deploy to staging → sign-off → manual production release with backup and rollback plan.
- Versioning: semantic versions, `CHANGELOG.md`, "What's new" prompt for users, version in footer and `/api/health`.
- Database: additive migrations first, never edit applied migrations, remove old columns only in a later release.
- Feature flags for risky features; `SYNC_PAUSED` for heavy migrations.
- Live-use rules (what happens to someone mid-course during a change): `BUSINESS_RULES.md` §15 and `RELEASE_MANAGEMENT.md` §13.

Details: `RELEASE_MANAGEMENT.md`.

## 11. Testing

| Layer | Tooling | Focus |
|---|---|---|
| Unit | Vitest | scoring, cycles, row parsers/validators, policies |
| Integration | Vitest + Postgres + fake `SheetReader` | full sync paths, auto-assign, deactivation, assessments, impact |
| API | Vitest | auth, validation, role matrix |
| E2E | Playwright | main flows per role, sync issues page |

Rules: no Google calls in tests; every edge case in `edge-cases.md` that is marked "Covered" or "Default" must have a test; coverage targets pure logic ≥ 95%, services ≥ 85%, overall ≥ 80%. Details: `TESTING.md`.

## 12. Working agreements (for developers and Cursor)

1. Read the relevant spec section before coding; if unclear, ask rather than guess; record decisions in `DECISIONS.md`.
2. Build one phase at a time from `BUILD_PLAN.md`; don't build later phases early.
3. Sheet-managed data is read-only in the app: never add create/update/delete for it.
4. Every change ships with tests, loading/empty/error states, and authorization checks (positive and negative).
5. Schema changes update `DATABASE_SCHEMA.md` in the same change; behaviour changes update `BUSINESS_RULES.md`.
6. Lint, typecheck and tests must pass before a phase is called done.
7. Use a fresh Cursor chat per phase; the docs and `.cursor/rules` carry the memory.

## 13. Delivery plan

| Phase | Outcome |
|---|---|
| 0 | Scaffold, tooling, CI |
| 1 | Schema, auth, read-only org screens |
| 2 | Sheet sync: departments and users, Sync admin page |
| 3 | Sheet sync: KPIs and scores; read-only KPI views |
| 4 | Sheet sync: courses; library and content player |
| 5 | Assignments and assessments |
| 6 | Auto-assignment and impact |
| 7 | Notifications and daily job |
| 8 | Dashboards |
| 9 | Reports, audit, settings |
| 10 | Hardening, release readiness, real-sheet dry run, pilot |

Acceptance checks per phase: `BUILD_PLAN.md`. The Cursor prompts are kept outside this repository.

## 14. Risks and technical debt to watch

| Risk | Mitigation |
|---|---|
| Sheet typos or half-entered rows create bad scores or assignments | Row validation, audit, manager removal, `final` flag on results, only ended cycles, staleness guard |
| Sheet structure drift breaks the sync | Header checks, staging sheet, release process for sheet changes |
| Mass or accidental changes in the sheet | Safety stops (empty tab, mass deactivation, no admin left), sheet version history |
| Honour-system "viewed" tracking | Assessment is the real gate; revisit with tracked hosting later |
| Single-instance assumptions (local file storage, in-memory rate limits) | Use S3 and a shared limiter before scaling to multiple instances |
| No AV scanning of submission files | Restrict types and sizes; consider scanning later |

## 15. Where to find things

| Need | File |
|---|---|
| Why we are building this | `Problem statement.md` |
| What can go wrong / unusual cases | `edge-cases.md` |
| Exact behaviour | `BUSINESS_RULES.md` |
| Sheet layout and sync rules | `SHEET_SYNC.md` |
| Tables | `DATABASE_SCHEMA.md` |
| Endpoints | `API_SPEC.md` |
| Screens | `UI_SPEC.md` |
| Code structure and conventions | `ARCHITECTURE.md` |
| Build order and acceptance checks | `BUILD_PLAN.md` |
| Tests | `TESTING.md` |
| Releasing and live changes | `RELEASE_MANAGEMENT.md` |
| Decisions | `DECISIONS.md` |
