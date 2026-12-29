# Testing Strategy

## Layers

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | Pure functions: `scoring.ts`, `cycles.ts`, sheet row parsers/validators, policies, formatters |
| Integration | Vitest + real Postgres (test DB, reset per suite) | `runSync` with a **fake `SheetReader`** (fixture tabs), services, transactions, constraints, auto-assign, deactivation, impact |
| API | Vitest + route handler calls | Auth, validation, envelope, role access matrix |
| E2E | Playwright | Main flows per role |

Use a dedicated test database (`DATABASE_URL_TEST`), run migrations before the suite, truncate between tests. Provide sheet fixtures (`tests/fixtures/sheet/*.ts`: a `buildSheet({users, kpis, actuals, ...})` helper that returns tab rows) rather than inserting rows directly, so tests exercise the real sync path. Factories (`makeAssignment`, `makeAttempt`) are fine for app-owned data.

Every row in `docs/edge-cases.md` with status **Covered** or **Default** must have a test whose name contains its ID (for example `EC-A08 does not assign from backfilled history`).

## Must-have test cases

### Scoring and cycles (unit)
- Higher-is-better: 80/100 → 80%; 120/100 → 120%; cap at 200%.
- Lower-is-better: target 4h, value 5h → 80%; value 0 → 200%; value 2h → 200% cap.
- Status boundaries: exactly 100 → ON_TRACK; exactly threshold → AT_RISK; threshold − 0.01 → CRITICAL.
- Cycle keys for months/quarters, year boundaries (Dec → Jan), timezone boundary (a date 00:30 IST vs UTC), `cycleKey` parsing from text / date / serial.

### Authorization (API, every endpoint)
- Employee cannot read another employee's scores/assignments (403/404).
- Manager A cannot see or edit manager B's team, KPIs or assignments.
- Employees and managers cannot create or edit users, departments, or courses. Employees cannot create or edit KPIs or results. Managers cannot edit another department's KPIs or change course links. Managers cannot enter results for someone outside their team.
- Result drafts do not create a score or assignment. Confirming a raw value uses the existing scoring path. A correction keeps the score id and snapshot, and audits the human actor.
- Admin course writes keep course, content, and question ids, keep viewed marks after reorder, keep in-progress attempt questions, refuse publish without content and a valid assessment, archive instead of deleting, and audit the admin.
- Admin department and user writes keep ids, audit the admin, refuse a save that leaves no active admin, and cancel open assignments on deactivate.
- Only admins can run "Sync now" and read sync issues.
- Deactivated user's existing session is rejected.
- `/api/cron/daily` rejects missing/invalid secret.
- ADMIN login lands on /admin.
- Admin menu has no My KPIs, My Training, Library, Team Dashboard or Team.
- Opening an employee-only page redirects to /admin.
- GET /api/dashboard/employee returns 403 for ADMIN (EC-U13).
- Managers and employees are unaffected.

### Sheet sync: organisation data
- Valid fixture creates departments, users, department heads; no welcome email at sync; "Send welcome emails" sends a throttled email with a fresh token to every pending user and sets `welcomeSentAt`; a role change alerts all admins; second run with identical data → zero changes.
- Required header missing → tab skipped (`TAB_HEADER_MISSING`), other tabs still synced, run is PARTIAL.
- Duplicate keys, unknown department/manager, bad enum values → row issues with correct row numbers; valid rows still applied.
- Set user INACTIVE: assignments → CANCELLED, history kept, login blocked, manager notified.
- Manager INACTIVE while active reports remain → `MANAGER_HAS_REPORTS`; department head INACTIVE without a new head → `DEPARTMENT_NEEDS_HEAD`; both resolve once the sheet is fixed.
- Row removed from sheet → nothing deleted, `MISSING_FROM_SHEET` warning.
- Mass deactivation above the % guard → `SAFETY_STOP_MASS_DEACTIVATION`; with force it applies. Empty tab → `SAFETY_STOP_EMPTY`.
- Transfer: old scores keep old `departmentId`; new department's KPIs apply to later scores.
- Concurrent runs: second run rejected while one is RUNNING; stale lock (> 15 min) is released.

### Sheet sync: KPIs and scores
- `cycleKey` accepted as text, real date (monthly), and serial number; mismatch with frequency → `CYCLE_FORMAT_MISMATCH`; cycle not ended → ignored with `CYCLE_NOT_ENDED`; row with `final` FALSE/blank → ignored with `NOT_FINAL`; final flipped back to FALSE → score unchanged plus `FINAL_WITHDRAWN`.
- Actuals for unknown employee / KPI not in the employee's department / archived KPI / excluded employee → issue, row skipped.
- New Actuals row → score with snapshot; unchanged re-run → no write; changed value → recomputed with the stored snapshot and `SCORE_CHANGED_BY_SYNC` audit.
- KPI target changed in the sheet → old scores unchanged, new scores use new target.
- Changing `direction`/`frequency` of a KPI that has scores → `KPI_LOCKED_FIELD`.
- No endpoint or page can create or edit a score (assert 404/405 and absence in the UI).
- One `KPI_SCORE_RECORDED` notification per employee per sync, not per row.

### Sheet sync: courses
- PUBLISHED course without content/assessment/valid questions stays DRAFT with `COURSE_NOT_PUBLISHABLE`.
- Quiz question edited in the sheet is updated in place; removed row becomes inactive; an in-progress attempt still grades with its `questionIds` snapshot.
- Links to unknown KPI/course → issue; valid links applied.

### Auto-assignment (most important)
- Critical Actuals row + 3 mapped published courses → 3 assignments, deadline = now + ruleDeadlineDays.
- Draft/archived course skipped.
- Existing active assignment for a course → skipped, no duplicate (also at DB level with concurrent saves).
- Re-running the sync → no duplicates; changing the value in the sheet to AT_RISK → existing assignments untouched.
- N = 2: first critical cycle no trigger; second consecutive triggers; a skipped cycle breaks the streak.
- Excluded employee, inactive employee, archived KPI → no trigger.
- Previously completed course + new critical → new assignment created.
- No cap: 8 mapped courses → 8 assignments; overload flag true at > 5 active.

### Assessments
- Assessment locked until all content viewed.
- Quiz grading: partial score math, pass at exactly pass mark, fail below.
- Attempt limits: 3 attempts then FAILED; reset adds bonus attempts and re-opens.
- Only one in-progress attempt; expired time-limited attempt counts as used with 0.
- Submission flow: PENDING_REVIEW → graded pass/fail; manager of someone else cannot grade.
- Results do not reveal correct answers before completion.
- Overdue is derived correctly; completing late sets "late".

### Impact
- Completion creates ImpactRecord with baseline from triggering score.
- Next two later scores fill after1/after2 in order; a score in the same cycle as completion is ignored.
- Editing a score recomputes dependent slots.
- Aggregates exclude empty slots and report sample size.

### Notifications and cron
- Each event notifies correct recipients; emails respect preferences except critical ones.
- Daily job: reminders at 7 and 1 days, overdue once, idempotent on second run, changed deadline re-triggers reminders.
- Email failure does not roll back the main action.

### Dashboards
- Seed deterministic data and assert each metric (completion rate, on-time rate, KPI health shares, heatmap cells, action-list counts) against hand-computed values.
- Manager dashboard excludes inactive users and other teams.

### Live-use scenarios (integration/e2e)
- Employee has a quiz attempt in progress: refresh mid-quiz and answers are still there; deploy-style restart of the test server mid-attempt loses nothing.
- Pass mark changed from 70 to 80 after an attempt started: that attempt is still graded at 70; a new attempt uses 80.
- Quiz question edited via sync during an attempt: attempt graded on its original `questionIds`.
- Manager removes the assignment while the employee is in the player: next save/submit returns `ASSIGNMENT_NOT_ACTIVE` and the UI shows a friendly message.
- Content link changed or item removed via sync mid-course: progress stays valid and recalculates on active items.
- Employee set INACTIVE via sync while logged in: next request is rejected.
- Sync interrupted halfway (simulated crash) then re-run: ends in the same state as an uninterrupted run, no duplicates.
- "What's new" shows once per version per user and stops after dismissal.
- Time limit runs out while the person is away: the attempt is auto-submitted with saved answers and graded (EC-AS06).
- `Users` row with a matching `employeeCode` but a new email updates the email in place, audits it and alerts admins; same email with a different code is rejected (EC-U03).
- `Actuals` row with `department` stores the score under that department (EC-U09).
- Two courses completed for one KPI in the same cycle window: impact views show the overlap note and count (EC-I05).
- Same course completed earlier and KPI critical again: new assignment created and the manager sees "Previously completed on" (EC-A11).

### E2E (Playwright)
1. Fixture sheet adds a department, manager and employee; sync runs; admin presses Send welcome emails; employee sets password from the welcome link.
2. Fixture sheet adds a KPI, a course link and a critical Actuals row; sync runs → employee sees the auto-assigned training.
3. Employee completes content, fails then passes the quiz → completed; dashboard shows progress.
4. Manager edits the deadline and removes one assignment with a reason.
5. Employee submits an assignment; manager grades it.
6. Next-cycle Actuals row (new sync) shows impact on employee and admin dashboards.
7. Fixture sheet sets the employee INACTIVE; sync runs; employee can no longer log in.
8. Admin opens the Sync page, sees an issue from a bad row, downloads the issues CSV.

## Coverage expectation
Pure logic ≥ 95%, services ≥ 85%, overall ≥ 80%. No merge with failing tests.
