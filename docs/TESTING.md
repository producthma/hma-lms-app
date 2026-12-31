# Testing Strategy

## Layers

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | Pure functions: `scoring.ts`, `cycles.ts`, policies, formatters |
| Integration | Vitest + real Postgres (test DB, reset per suite) | App services, transactions, constraints, auto-assign, deactivation, impact, and a check that historical sync rows stay |
| API | Vitest + route handler calls | Auth, validation, envelope, role access matrix |
| E2E | Playwright | Main flows per role |

Use a dedicated test database (`DATABASE_URL_TEST`), run migrations before the suite, truncate between tests. Insert departments, users, KPIs, courses, and results directly. The Product department script is dry-run by default; unit tests cover its catalogue, percent scale, exclusions, and argument parsing. Do not run that script against the live or development database from the test suite. A cutover test confirms historical `SyncRun` and `SyncIssue` rows stay, and that the sheet sync implementation is gone. Do not seed or test against the live or development database.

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
- Employees cannot create or edit users, departments, or courses. Managers cannot create or edit users or departments. Managers can open `/manager/courses` and cannot open `/admin/courses`. Admins cannot open `/manager/courses`. Employees cannot create or edit KPIs or results. Managers cannot edit another department's KPIs or change that department's course links. A manager can link and unlink published courses on their own department KPIs. Managers cannot enter results for someone outside their team. Managers cannot assign training to anyone outside their department.
- Admin bulk assignment covers all employees, all managers, and individuals. Duplicates are skipped. Inactive users are not assigned.
- Result drafts do not create a score or assignment. Confirming a raw value uses the existing scoring path. A correction keeps the score id and snapshot, and audits the human actor.
- An old correction reason counts on the results grid, hides its box, and shows on that employee's KPI history. A new score-note reason also counts. A score with both shows once. Draft notes never appear as reasons. Saving a reason succeeds, including when the database pool has one connection. A score that already has an old correction reason still refuses a second save.
- Admin course writes keep course, content, and question ids, keep viewed marks after reorder, keep in-progress attempt questions, refuse publish without content and a valid assessment, archive instead of deleting, and audit the admin.
- An admin can permanently delete an unused course, and a course that only has untouched assignments. Those assignments and their notifications are gone. Delete is refused with counts when any assignment has started. Managers and employees get 403. The delete writes `COURSE_DELETED` with a snapshot. Old audit events still list. A deleted course is not auto-assigned again.
- Admin department and user writes keep ids, audit the admin, refuse a save that leaves no active admin, and cancel open assignments on deactivate.
- Sync history endpoints and `/admin/sync` are gone. `POST /api/sync/scores/:id/auto-assign` stays admin-only.
- Deactivated user's existing session is rejected.
- `/api/cron/daily` rejects missing/invalid secret.
- ADMIN login lands on /admin.
- Admin menu has no My KPIs, My Training, Library, Team Dashboard or Team.
- Opening an employee-only page redirects to /admin.
- GET /api/dashboard/employee returns 403 for ADMIN (EC-U13).
- Managers and employees are unaffected.

### Sheet sync cleanup
- The sheet reader, planners, apply code, `runSync`, sync history routes, `/admin/sync`, and sync settings are gone.
- Historical `SyncRun` and `SyncIssue` rows stay readable on the test database.
- Score list routes stay read-only. Result writes stay on the results routes.

### Auto-assignment (most important)
- A confirmed miss (achievement < 100) assigns one course: linked published courses first, ordered by courseCode then title; otherwise a library match; otherwise none, with an in-app notice to the manager and admins.
- Draft/archived course skipped. A course the person already has, including Completed, is skipped.
- One KPI_AUTO course per KPI per person per month. Overload flag true at > 5 active; assignment is not blocked.
- consecutiveCycles no longer gates assignment. Confirm still skips a cycle older than 2 cycles. A correction re-checks the edited cycle.
- No personal assignment, inactive employee, archived KPI → no trigger.
- A correction that meets the target removes an unstarted auto course for that month. A started or finished course stays.
- Backfill creates assignments from department KPIs minus exclusions, with personal target equal to the KPI target. Changing a personal target does not rewrite old scores.
- Personal-target edits: admin can change anyone, an own-team manager can change a report, another team's manager gets 403, and an employee gets 403. Bulk "set everyone's target" reports the change count, a manager bulk change stays on their team, and each change writes `KPI_PERSON_TARGET_UPDATED` with old and new values.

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
- Quiz question edited in the app during an attempt: attempt graded on its original `questionIds`.
- Manager removes the assignment while the employee is in the player: next save/submit returns `ASSIGNMENT_NOT_ACTIVE` and the UI shows a friendly message.
- Content link changed or item removed in the app mid-course: progress stays valid and recalculates on active items.
- Employee set INACTIVE in the app while logged in: next request is rejected.
- "What's new" shows once per version per user and stops after dismissal.
- Time limit runs out while the person is away: the attempt is auto-submitted with saved answers and graded (EC-AS06).
- An admin email change with a matching `employeeCode` updates the email in place, audits it and alerts admins (EC-U03).
- Two courses completed for one KPI in the same cycle window: impact views show the overlap note and count (EC-I05).
- Same course already held, including Completed: auto-assign skips it and picks another course or reports that none was found.

### E2E (Playwright)
1. Admin creates a department, manager, and employee, then presses Send welcome emails; employee sets password from the welcome link.
2. Manager or admin creates a KPI, links a course, and confirms a critical result → employee sees the auto-assigned training.
3. Employee completes content, fails then passes the quiz → completed; dashboard shows progress.
4. Manager edits the deadline and removes one assignment with a reason.
5. Employee submits an assignment; manager grades it.
6. Next-cycle result shows impact on employee and admin dashboards.
7. Admin sets the employee INACTIVE; employee can no longer log in.
8. Admin opens Settings and does not see sync interval or safety-stop fields. `/admin/sync` is gone. Settings shows the Send test email panel. E2E does not send mail.

## Coverage expectation
Pure logic ≥ 95%, services ≥ 85%, overall ≥ 80%. No merge with failing tests.
