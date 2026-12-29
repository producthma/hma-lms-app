# Build Plan

Build in order. Each phase ends with a working, tested vertical slice. Tick boxes as you go. **Do not start a phase until the previous phase's acceptance checks pass.**

Key idea: **the app is the master for data and KPI results.** Sheet sync code is removed. The app calculates scores, auto-assigns training, runs courses and assessments, and shows dashboards. Historical `SyncRun` and `SyncIssue` rows stay.

Legend: **FR** = PRD requirement. "Done when" lists the acceptance checks.

---

## Phase 0 — Scaffold and tooling
- [ ] Next.js app (TypeScript strict, App Router, Tailwind, ESLint); deps from `ARCHITECTURE.md`
- [ ] shadcn/ui base components (button, input, select, dialog, table, tabs, badge, toast, dropdown, form, skeleton, card, sheet)
- [ ] Prisma, `.env.example`, docker-compose Postgres (dev)
- [ ] Folder structure, `errors.ts`, response envelope + `handle()`, `db.ts`, `settings.ts`
- [ ] Vitest + Playwright, scripts (`dev, build, lint, typecheck, test, test:e2e, db:migrate, db:seed`), CI

**Done when:** `npm run dev` shows a placeholder page; lint, typecheck and an example test pass.

## Phase 1 — Schema, auth, read-only org screens (FR-1, FR-3, FR-4)
- [ ] Prisma schema from `DATABASE_SCHEMA.md` + raw-SQL partial index, migrate
- [ ] Credentials login, JWT, status check, middleware, role-based nav shell
- [ ] Forgot/reset password and welcome set-password tokens; `Mailer` (console transport in dev)
- [ ] Policies (`getTeamUserIds`, `canViewUser`, role guards), `audit.service.ts`
- [ ] Read-only pages/endpoints: users, departments (admin), resend welcome email
- [ ] Temporary dev seed that inserts a few users directly (replaced by the sync-based seed in Phase 2)

**Done when:** users can log in/reset passwords; an inactive user is rejected immediately; employee cannot open `/admin` or another user's data (tested).

## Phase 2 — Sheet sync: organisation data (FR-2, FR-2a to FR-2d)
- [ ] `SheetReader` interface + Google implementation (service account, readonly scope) + in-memory fake for tests
- [ ] `SyncRun` / `SyncIssue` models, lock, run history, per-tab parsing/validation framework with issue codes
- [ ] Sync tabs: `Departments`, `Users` (create, update, deactivate, reactivate, transfer), department heads, integrity rules (`MANAGER_HAS_REPORTS`, `DEPARTMENT_NEEDS_HEAD`), safety stops
- [ ] Deactivation side effects (cancel assignments, audit, notifications) per `BUSINESS_RULES.md` §8
- [ ] Held welcome emails: `welcomeEmailsMode` (default HOLD), admin "Send welcome emails" (all pending or selected) with throttling, `welcomeSentAt`; role-change alerts to all admins
- [ ] `POST /api/cron/sync`, `POST /api/sync/run`, sync status/runs/issues endpoints
- [ ] Admin Sync page (status, Sync now, issues table, CSV download)
- [ ] Replace the dev seed with a fixture-sheet seed that runs through `runSync`

**Done when:** adding a row in the fixture sheet creates the user (no email yet), and "Send welcome emails" then sends it; setting INACTIVE deactivates and cancels assignments; removing a row does nothing except a `MISSING_FROM_SHEET` warning; mass-deactivation guard blocks; re-running the sync changes nothing; every issue code has a test.

## Phase 3 — Sheet sync: KPIs and scores (FR-5 to FR-14)
- [ ] `cycles.ts` and `scoring.ts` as pure functions with exhaustive unit tests
- [ ] Sync tabs: `KPIs` (with locked-field rule), `KpiExclusions`, `Actuals`
- [ ] Score upsert with snapshots, value-change handling, audit `SCORE_CHANGED_BY_SYNC`, cycle-ended, `final`-flag and format checks, date/serial parsing of `cycleKey`
- [ ] Read-only KPI pages (manager/employee), `GET /scores`, `/scores/grid`, `/scores/history`
- [ ] Employee KPI detail with trend chart (target and threshold lines); manager team results view

**Done when:** formulas match `BUSINESS_RULES.md` §2 for both directions including edge cases; a KPI target change does not alter old scores; `direction`/`frequency` change on a KPI with scores is rejected; there is no way to create or edit a score in the UI or API.

## Phase 4 — Sheet sync: courses and library (FR-21 to FR-25)
- [ ] Sync tabs: `Courses`, `CourseContent`, `QuizQuestions`, `KpiCourseLinks` with publish validation (`COURSE_NOT_PUBLISHABLE`) and question versioning (inactive instead of deleted)
- [ ] Library browse/search/filter, course detail, self-enroll
- [ ] Admin read-only course catalogue with "problems" flag
- [ ] Link-based content player (embed for YouTube/Drive, else open link)

**Done when:** a course appears in the library only when the sheet says PUBLISHED *and* it passes validation; links open correctly; unpublished/archived courses never appear in the library; KPI→course links show on KPI pages.

## Phase 5 — Assignments and assessments (FR-26 to FR-31)
- [ ] Assignment service: manual assign, self-enroll, edit deadline/mandatory, remove with reason, swap course, derived overdue/late
- [ ] Content progress ("Mark as viewed"), status transitions, assessment unlock rule
- [ ] Quiz attempts: start, shuffle, **server-side autosave of answers**, submit, auto-grade with the pass mark stored at attempt start (`passPctAtStart`), limits, time limit, result rules, `questionIds` snapshot
- [ ] Friendly `ASSIGNMENT_NOT_ACTIVE` handling when an assignment is removed mid-session
- [ ] Submission attempts: file/text, `StorageProvider` (local + S3, submission files only), review queue, grading
- [ ] FAILED handling: reset attempts / reassign
- [ ] Employee pages (`/training`, player, assessment) and manager pages (assignments table, reviews)

**Done when:** assign → view → unlock → fail → retry → pass → COMPLETED; attempts exhausted → FAILED → manager resets; best score recorded; one active assignment per user+course enforced by the DB; submission files unreachable by other users.

## Phase 6 — Auto-assignment and impact (FR-15 to FR-20a, FR-32, FR-33)
- [ ] `autoAssign.service.ts` called inside the score transaction during sync
- [ ] Consecutive-cycle logic with contiguous cycles; idempotency; skipped reasons in the run summary
- [ ] Overload warning from setting; source + triggering KPI shown everywhere
- [ ] Impact records on completion; filled/recomputed by later syncs; aggregation helpers with sample size

**Done when:** a CRITICAL result in the sheet assigns every published mapped course once; re-syncing or changing the value doesn't duplicate; N=2 requires two consecutive critical cycles; excluded/inactive/archived never trigger; impact deltas correct for 1 and 2 cycles; overload warning at > 5 active.

## Phase 7 — Notifications and daily job (FR-34 to FR-36)
- [ ] Notification service (in-app + email), templates, dedupe keys, critical vs preference emails, one score summary per employee per sync
- [ ] Bell + page, profile preference
- [ ] `/api/cron/daily`: 7-day / 1-day reminders, overdue alerts to employee + manager, token cleanup (idempotent)
- [ ] Admin alerts: sync FAILED or new issues

**Done when:** every event in `BUSINESS_RULES.md` §10 reaches the right person; running the job twice sends nothing twice; a changed deadline re-triggers reminders.

## Phase 8 — Dashboards (PRD section 5)
- [ ] `dashboard.service.ts` per `BUSINESS_RULES.md` §11
- [ ] Employee, manager (heatmap, status tiles, action list, overload, impact) and admin dashboards; "Data last synced" label; stale-data banner
- [ ] Performance pass (< 3 s for ~200 users)

**Done when:** each metric matches hand-computed values from fixture data; managers only see their team; empty states render.

## Phase 9 — Reports, audit, settings
- [ ] Report endpoints + UI with CSV/XLSX export
- [ ] Audit log viewer with diff; settings page with validation and audit

**Done when:** each report exports and opens in Excel; each audit event in `BUSINESS_RULES.md` §13 appears when triggered.

## Phase 10 — Hardening and release
- [ ] Permission test sweep, accessibility and responsive passes, security checklist
- [ ] Real Google Sheet setup: service account, share as Viewer, template tabs with dropdown validation and plain-text `cycleKey` column, protected ranges, runbook for whoever maintains the sheet
- [ ] Production env, DB backups, cron schedules (sync every 10 min, daily job), storage config
- [ ] **"What's new" prompt + version footer, update-available banner, maintenance banner** (`GET/POST` what's-new endpoints, `lastSeenVersion`)
- [ ] **Release readiness per `RELEASE_MANAGEMENT.md`:** staging environment + staging sheet (non-emailing), CI/CD (auto-deploy staging, manual approved production release), `APP_VERSION` + `GET /api/health`, `CHANGELOG.md`, feature-flag helper (`isFeatureEnabled`), `SYNC_PAUSED` switch, rollback rehearsed, backup restore tested, monitoring/alerts
- [ ] Load real data via the sheet, UAT with one pilot department, then roll out

**Done when:** all tests green, a full dry-run sync against the real sheet passes with zero unexpected issues, a rollback and a backup restore have been rehearsed on staging, the go-live checklist in `RELEASE_MANAGEMENT.md` section 12 is ticked, pilot signs off.

---

## Backlog (v1.1 and later, approved as not part of v1)
- "Report a broken link" button on course content, and optionally a periodic link checker
- Antivirus scanning for submission files (if files from outside the organisation are ever accepted)
- Leave handling (pause deadlines) and a holiday calendar for deadlines
- Certificates, badges, learning paths, integrations (see PRD v2)

## Definition of done (every task)
1. Matches the FR/behaviour in the docs; deviations are written in `docs/DECISIONS.md`.
2. Authorization verified for every role (positive and negative tests).
3. Input validated with Zod; errors use the envelope and codes.
4. Unit tests for pure logic, integration tests for services, e2e for the main flow of the phase.
5. Loading, empty and error states in the UI.
6. No `any`, no unused code, lint and typecheck clean.
7. Relevant rows of `docs/edge-cases.md` (status Covered or Default) are implemented and tested, with the ID in the test name.
