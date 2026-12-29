# Business Rules

This is the **source of truth for behaviour**. Admins can write departments, users, and courses in the app. Managers and admins can write KPI definitions and exclusions in the app, and admins can change KPI course links. Managers can enter and correct KPI results for their own team, and admins can do this for every department. Employees only view. People enter the raw result, and the app calculates achievement and status. Sheet sync is still on, so the next sync can overwrite in-app department, user, KPI, course, and result edits. Implement these as pure functions and services with unit tests. FR numbers refer to the PRD.

## 1. Cycles (`src/server/lib/cycles.ts`)

- Frequency per KPI: `MONTHLY` or `QUARTERLY`.
- `cycleKey`: monthly `YYYY-MM` (e.g. `2026-12`); quarterly `YYYY-Qn` (e.g. `2026-Q4`). Quarters are calendar quarters.
- `cycleStart` / `cycleEnd` are computed in the configured timezone (default `Asia/Kolkata`) and stored as UTC instants.
- **Only ended cycles are processed:** a result is used only when its cycle has **ended** (`cycleEnd <= now`). A row for a cycle still in progress is ignored until the cycle ends (`CYCLE_NOT_ENDED`, informational), so partial-month figures never trigger training.
- There is no open/closed cycle and no edit reason: the sheet is the master, so a changed value in the sheet simply updates the score on the next sync. Every change is audit-logged (§4).
- **Parsing:** the sheet's `cycleKey` may arrive as text (`2026-12`), a real date (monthly: use the year and month) or a date serial number. Normalise to the canonical key, then check it matches the KPI's frequency (`CYCLE_FORMAT_MISMATCH`).
- Helper functions required: `parseCycleKey(raw, frequency)`, `getCycleKey(date, frequency)`, `getCycleBounds(cycleKey)`, `previousCycleKey(cycleKey)`, `nextCycleKey(cycleKey)`, `currentCycleKey(frequency, now)`.

## 2. KPI score calculation (`src/server/lib/scoring.ts`) — FR-12

Inputs: `value`, `target` (> 0), `direction`, `thresholdPct`.

```
if direction == HIGHER_IS_BETTER:  achievementPct = value / target * 100
if direction == LOWER_IS_BETTER:   achievementPct = (value <= 0) ? 200 : target / value * 100
achievementPct = clamp(achievementPct, 0, 200)   // round to 2 decimals
```

Status:
```
achievementPct >= 100            -> ON_TRACK
thresholdPct <= pct < 100        -> AT_RISK
pct < thresholdPct               -> CRITICAL
```

Validation: `target > 0`; `1 <= thresholdPct <= 99`; `value >= 0`.

**Only `CRITICAL` triggers training** (the KPI's "threshold for triggering training", FR-6). `AT_RISK` is a warning on dashboards but does not auto-assign.

## 3. KPI management rules — FR-5 to FR-9

Managers can create and edit KPIs and exclusions for their own department. Admins can do this for every department, and only admins can link or unlink courses. Employees only view. Archive keeps the KPI id and score history. Sheet sync is still on, so the next sync can overwrite these edits.

- **Predefined templates (FR-5):** the sheet itself acts as the template library: keep a template/example department tab or copy rows. There is no separate template table in the app.
- **Creating/editing (FR-6, FR-7):** a new row creates the KPI; changed cells update it on the next sync.
  - Changes to `target`, `thresholdPct`, rule fields apply **only to scores synced afterwards**. Existing scores keep their snapshots and are not recalculated.
  - Changing `direction` or `frequency` of a KPI that already has scores is **rejected** with `KPI_LOCKED_FIELD`: add a new KPI row and archive the old one.
  - `status = ARCHIVED`: hidden from current views, kept in history, never triggers assignments.
- **Department-specific (FR-8):** every active employee gets the active KPIs of their department, except where the `KpiExclusions` tab excludes them. An excluded KPI is not shown for that employee and never triggers.
- **Employee changes department (FR-2d):** old scores stay with the old KPIs (`KpiScore.departmentId` is a snapshot); the new department's KPIs apply from the next scores.
- **Who can edit KPIs (FR-9):** a manager for their own department, and an admin for every department. Employees cannot edit. The app records the signed-in actor on each write.

## 4. KPI scores — FR-10 to FR-14

Managers and admins can enter a raw result in the app for one employee, KPI, and ended cycle, including a department cycle grid. A draft is stored separately and does not score or assign until it is confirmed. Nobody enters an achievement percent. The app calculates achievement and status with the existing scoring path. The sheet's `Actuals` tab can still create or change a confirmed score while sync stays on.

For each valid Actuals row **with `final = TRUE`** (rows that are not final are ignored and counted on the Sync page, `NOT_FINAL`), in one transaction per score:
1. Resolve the KPI via the row's optional `department` column (if given) or else the employee's current department, plus `kpiName`; the score is stored under that department (EC-U09); skip with an issue if unknown/archived/excluded/not final/cycle not ended/format mismatch.
2. **New score:** snapshot `targetAtTime`, `thresholdAtTime`, `directionAtTime`, `departmentId` from the KPI as it is now; compute `achievementPct` and `status` (§2).
3. **Existing score, value unchanged:** do nothing.
4. **Existing score, value changed:** keep the stored snapshot, recompute `achievementPct` and `status` with it, write `AuditLog` `SCORE_CHANGED_BY_SYNC` (before/after).
5. Run **auto-assignment** (§5) and **impact update** (§9) for this user + KPI.
6. Queue a `KPI_SCORE_RECORDED` notification: **one summary per employee per sync** ("2 new KPI results were recorded for 2026-12"), not one per row.

Employees see their scores as soon as a result is confirmed. A correction keeps the score id and snapshot, recomputes achievement and status from that snapshot, re-runs auto-assignment without duplicating an assignment, recomputes impact, and notifies the employee. Historical cycles still follow the existing staleness guard, so confirming an old cycle does not assign training again.

## 5. Auto-assignment engine (`autoAssign.service.ts`) — FR-15 to FR-20a

Triggered by the sheet sync whenever a score is created or its value changes (section 4), inside the same transaction as the score write. An admin can also re-run it for one score from the Sync page (rare).

```
function runAutoAssign(score, tx):
  kpi = score.kpi
  user = score.user
  if kpi.status != ACTIVE or user.status != ACTIVE: return
  if exclusion(kpi, user): return
  if score.status != CRITICAL: return

  // consecutive-cycle check (rule: N cycles)
  N = kpi.ruleConsecutiveCycles
  recent = last N scores for (kpi, user) ordered by cycleStart desc, ending at THIS cycle
  consecutive = recent has N rows AND every row has achievementPct < its own thresholdAtTime
                AND the cycles are contiguous (no skipped cycle keys)
  if not consecutive: return

  for each course in kpi.mappedCourses where course.status == PUBLISHED:
      if active assignment exists for (user, course): skip          // FR-18
      create Assignment {
        source: KPI_AUTO, triggeringKpiId: kpi.id, triggeringScoreId: score.id,
        deadline: now + kpi.ruleDeadlineDays (end of that day, tz),
        mandatory: kpi.ruleMandatory, assignedById: null
      }
      // idempotent thanks to unique(triggeringScoreId, courseId) + partial unique index
  notify user (ASSIGNMENT_CREATED, one notification summarising N courses)
  notify manager (in-app summary: "3 trainings auto-assigned to X for KPI Y")
```

Rules:
- **Evaluate the latest score:** after any score is created or changed, evaluate the trigger for the employee's **latest** cycle for that KPI (not necessarily the score that changed). A late-arriving earlier result can therefore complete a "N consecutive cycles" streak (edge case EC-A09).
- **Staleness guard:** auto-assign only if that latest cycle ended within the last 2 cycles (`staleCycles = 2`). Older or bulk-loaded history never creates assignments; the run summary reports `STALE_CYCLE`. This keeps the first sync, which loads history, from flooding employees (EC-A08).
- **All mapped trainings are assigned, with no cap** (PRD decision). Overload is surfaced by the warning (below).
- **Re-saving/editing a score** never creates duplicates (active-assignment check + unique constraint).
- **Score improves after edit:** existing auto-assigned trainings are **not** auto-removed. Manager decides.
- Course-to-KPI links come from the sheet's `KpiCourseLinks` tab; there is no linking screen in the app.
- If a course was completed earlier and the KPI turns critical again, a **new** assignment is created (no active one exists; no cooldown period). The manager's assignment view shows "Previously completed on <date>" for that course.
- **Overload warning (FR-20a):** `activeCount(user) > overloadWarnAt` (default 5) → manager dashboard shows a warning badge on that employee and in the action list. Computed on read, no stored flag.

### Manager edits (FR-19)

A manager can, for **their team members' assignments**:
- change the deadline (must be today or later; notify employee `ASSIGNMENT_UPDATED`),
- change the course (implemented as: remove the old assignment with reason `"Replaced"` and create a new `MANAGER` assignment),
- add extra training manually (`source = MANAGER`, `assignedById`),
- remove an assignment: `reason` **required**; status → `REMOVED`, `removedAt`, `removedReason`; audit `ASSIGNMENT_REMOVED`; notify employee.
- Mandatory flag can be toggled.
- Admin can do all of this for anyone.

Each assignment keeps its `source` and `triggeringKpiId` (FR-20).

## 6. Library and self-enrollment — FR-21 to FR-25

- Admins can create a draft course and edit its title, description, category, tags, duration, content links, assessment, and quiz questions in the app. Managers and employees only view published courses in the library. The library lists only `PUBLISHED` courses to everyone logged in; admins also see DRAFT/ARCHIVED in the catalogue.
- Content items are **links** (YouTube, Google Drive, PDF URL, etc.), not uploaded files. The player embeds where possible (YouTube, Drive preview) and otherwise opens the link in a new tab. Because embedded content cannot be tracked, the employee clicks **Mark as viewed** per item.
- **Self-enroll (FR-24):** creates `Assignment {source: SELF, deadline: null, mandatory: false}`. Blocked if an active assignment exists for that course (just open the existing one).
- Archiving a course: existing active assignments continue; no new assignments or enrollments.
- A course can only be PUBLISHED if it has **at least one content item and an assessment**. A QUIZ needs at least 1 active question; every question needs ≥ 2 options and a valid correct option. If a sheet row says `PUBLISHED` but fails this, the course stays `DRAFT` and the sync reports `COURSE_NOT_PUBLISHABLE`. An in-app publish is refused for the same reasons. If a later edit removes the last content or valid assessment, a published course returns to `DRAFT`.
- Content stays as links. Content ids stay stable when items are reordered, so viewed marks survive. Deactivating content keeps the id and progress.
- Changing a quiz question that an attempt already served keeps the original question id and text for that attempt. The edited question is stored as a new question. Attempts store the ids of the questions they served (`questionIds`) so past and in-progress results stay valid.
- Archive keeps the course id and existing assignments. Archive does not delete the course.
- Course page shows "supports KPIs: ..." derived from `KpiCourseMapping` (**[Decision]** KPI names are visible to everyone because they are not sensitive; scores are).
- Recommendations for the employee dashboard: published courses mapped to the employee's KPIs that are currently `AT_RISK` or `CRITICAL`, not already actively assigned, max 5.

## 7. Training progress and completion — FR-26 to FR-31

**Content progress:** employee marks/opens each content item → `ContentProgress` row. `progressPct = viewedItems / totalActiveItems * 100` (only `active` content items count; a content item removed from the sheet is set inactive, never deleted, so existing progress stays valid). Opening the first item moves status `ASSIGNED → IN_PROGRESS` and sets `startedAt`.

**Assessment unlock:** assessment is available only when all content items are viewed (`progressPct = 100`).

**Attempts:**
- Allowed attempts = `maxAttempts + attemptsBonus`.
- Starting an attempt creates `AssessmentAttempt` (`attemptNo = attemptsUsed + 1`) and increments `attemptsUsed`. Only one `IN_PROGRESS` attempt at a time. The attempt stores `passPctAtStart` (the pass mark at that moment) and `questionIds`.
- **Answers are saved on the server as the employee goes** (`PATCH /attempts/:id/answers`, debounced, after every answer). A browser refresh, a lost connection or an app update never loses answers. The time limit is measured from the server-side `startedAt`, so it keeps running correctly across refreshes.
- If `timeLimitMinutes` is set, a submission after `startedAt + limit (+30s tolerance)` has expired: the attempt is **auto-submitted with the answers saved so far and graded normally** (unanswered questions count as incorrect). Expiry is applied when the attempt is next opened and by the daily job, and it counts as a used attempt.

**QUIZ (auto-graded):**
- On submit: `scorePct = sum(points of correct answers) / sum(all points) * 100`, rounded to 2 decimals.
- `passed = scorePct >= passPctAtStart` (the global pass mark as it was when the attempt started, default 70; changing the setting later never changes attempts already started).
- Pass → assignment `COMPLETED`, `completedAt = now`, `bestScorePct` updated.
- Fail with attempts left → assignment stays `IN_PROGRESS`; show score and "attempts left".
- Fail with no attempts left → assignment `FAILED`; notify the manager (`TRAINING_FAILED`).
- Quiz results show which questions were wrong but **not** the correct answer until the assignment is COMPLETED (prevents trivial retries).
- Question and option order are shuffled per attempt.

**SUBMISSION (manually graded):**
- Employee submits text and/or a file (the only file uploads in the app; stored via `StorageProvider`). Attempt → `SUBMITTED`; assignment → `PENDING_REVIEW`; notify the manager (`SUBMISSION_PENDING_REVIEW`).
- Reviewer = employee's manager (admin can also grade). Reviewer enters `scorePct` (0 to 100) and optional feedback. `passed = scorePct >= passPct`.
- Pass → `COMPLETED`. Fail with attempts left → back to `IN_PROGRESS` with feedback. Fail with none left → `FAILED`.
- Notify employee with `ASSESSMENT_RESULT`.

**FAILED handling (FR-30):** manager (or admin) can **reset attempts** (`attemptsBonus += maxAttempts`, status → `IN_PROGRESS`, audit `ATTEMPTS_RESET`) or **reassign** (remove with reason + create new assignment).

**Best score:** `bestScorePct = max(all attempts)`; dashboards show best score and latest status (FR-29).

**Overdue (derived):** `deadline < now AND status IN (ASSIGNED, IN_PROGRESS)`. Overdue assignments can still be completed; completion after the deadline is shown as "Completed late" (derived `completedAt > deadline`).

## 8. User lifecycle — FR-2, FR-2a to FR-2d

Admins can create and edit users and departments in the app. Sheet sync is still on, so the next sync can overwrite those edits until cutover. The Admin area also offers **Resend welcome email**. Departments are archived, not deleted, and keep their ids. A department head must be an active manager in that department.

**Add (FR-2a):** a new row with a new `email` creates an ACTIVE user with no password and **does not email them yet**: welcome emails are **held until an admin sends them** (setting `welcomeEmailsMode`, default `HOLD`). On the Users page the admin presses **Send welcome emails** (all pending users, or selected ones); emails are sent throttled (default 20 per minute), each with a fresh set-password link valid 7 days from sending, and `User.welcomeSentAt` is recorded. "Pending" = ACTIVE, no password set, `welcomeSentAt` empty. Resending to one user is always possible. They automatically get their department's KPIs.
- Validation (row error if violated): `EMPLOYEE` needs `department` and `managerEmail`; `MANAGER` needs `department`; email unique (case-insensitive); manager must be an ACTIVE `MANAGER`/`ADMIN`, normally the department head.
- A new `MANAGER` becomes department head only if the `Departments` tab lists them in `managerEmail`.

**Remove (FR-2b, FR-2c):** set `status = INACTIVE`. Never delete the row. On the sync that applies it:
1. If the user is a manager with ACTIVE reports still pointing at them (per the sheet's final state) → row error `MANAGER_HAS_REPORTS`; nothing is changed for that user until the reports are reassigned in the sheet.
2. If the user is a department head and the `Departments` tab still names them → row error `DEPARTMENT_NEEDS_HEAD`.
3. Otherwise: `status = INACTIVE`, `deactivatedAt = now`.
4. All their active assignments → `CANCELLED` (history kept).
5. They drop out of active team counts, dashboards, overload checks, reminders and aggregates. Their history stays in reports when "include former employees" is ticked.
6. Active sessions stop working (the session callback checks status).
7. Audit `USER_DEACTIVATED`. The manager of the person gets an in-app notification.

**Reactivate:** set `status = ACTIVE` again; assignments are **not** restored.

**Email change:** if a `Users` row has an `employeeCode` that matches an existing user but a different `email`, the user's email is **updated in place** (history stays; audit `USER_EMAIL_CHANGED`; all admins notified; the person signs in with the new email). If the email matches but the code differs, the row is rejected (`EMPLOYEE_CODE_MISMATCH`). Without an `employeeCode`, email is the only identity: HR sets the old row INACTIVE and adds the new one, and history is not merged.
**Permanent delete:** not available in v1 (history is retained). A GDPR-style erasure would be a manual, documented database operation.
**Safety stop:** a sync that would deactivate more than `syncMassDeactivationPct` (default 25%) of active users is blocked (`SAFETY_STOP_MASS_DEACTIVATION`) unless an admin runs "Sync now (force)".

**Transfer (FR-2d):** change `department` and/or `managerEmail` in the sheet.
- Existing auto-assignments tied to the old department's KPIs stay (manager can remove them).
- The new department's active KPIs apply to scores synced afterwards.
- Audit `USER_TRANSFERRED`.

**Role change:** change `role` in the sheet. Every role change writes a `ROLE_CHANGED` audit entry and **alerts all admins** (in-app + email) with who changed to what. Demoting a MANAGER with active reports or who heads a department follows the same row errors as removal.

## 9. Impact tracking — FR-32, FR-33

`ImpactRecord` exists only for **KPI-linked** assignments (`source = KPI_AUTO`, or a `MANAGER` assignment explicitly tied to a KPI).

- **Created** when the assignment becomes `COMPLETED`: `baselineScoreId` = the `triggeringScoreId` (if null, the latest score for that KPI before completion), `baselineAchievementPct` copied from it.
- **Updated on every score created or changed by the sync** for (user, kpi): find impact records for that user+KPI whose `completedAt < cycleEnd of the new score's cycle` and which have empty slots:
  - `after1` = the first score whose cycle **starts after** the cycle containing `completedAt`.
  - `after2` = the second such score.
- **Delta** (computed on read): `after1Pct - baselinePct` and `after2Pct - baselinePct` in **percentage points**.
- Aggregations for dashboards: average delta per course, per department, per manager, per employee. Only count records with the slot filled; show the sample size ("n = 12").
- Edge: if a score is edited, recompute dependent impact slots in the same transaction.
- **Overlapping courses:** if several courses for the same KPI are completed in the same cycle window, each keeps its own record, but the KPI movement is shared. Dashboards show impact per KPI and per course, with an overlap count and a note ("movement shared with N other courses"), so averages aren't read as independent effects.

## 10. Notifications and daily job — FR-34 to FR-36

| Type | Recipient | Channel | Trigger |
|---|---|---|---|
| ASSIGNMENT_CREATED | employee (+ manager summary for auto) | in-app + email | assignment created |
| ASSIGNMENT_UPDATED | employee | in-app + email | deadline/mandatory changed |
| ASSIGNMENT_REMOVED | employee | in-app | removed by manager |
| DEADLINE_REMINDER_7D / 1D | employee | in-app + email | daily job |
| ASSIGNMENT_OVERDUE | employee **and** manager | in-app + email | daily job, first day overdue |
| ASSESSMENT_RESULT | employee | in-app + email | graded |
| SUBMISSION_PENDING_REVIEW | manager | in-app + email | submission made |
| TRAINING_FAILED | manager | in-app + email | attempts exhausted |
| KPI_SCORE_RECORDED | employee | in-app (+email if opted in) | sync recorded/changed scores (one summary per sync) |
| SYNC_FAILED | admins | in-app + email | a sync run FAILED or has new issues |
| WELCOME | new user | email | admin presses "Send welcome emails" (held by default, throttled) |
| ROLE_CHANGED_ALERT | all admins | in-app + email | a sync changes anyone's role |

- **Email preference (FR-36):** `User.emailNotifications` can turn off emails for non-critical types (`KPI_SCORE_RECORDED`, `ASSIGNMENT_UPDATED`, reminders, `ASSESSMENT_RESULT`). **Critical** (always emailed): `WELCOME`, `ASSIGNMENT_CREATED` (mandatory ones), `ASSIGNMENT_OVERDUE`, `SUBMISSION_PENDING_REVIEW`, `TRAINING_FAILED`.
- **Dedupe** via `dedupeKey` (e.g. `REMINDER_7D:{assignmentId}:{deadline}`); the daily job is idempotent.
- **Daily job (08:00 local):**
  1. For every active assignment with a deadline where `daysUntilDeadline` is 7 or 1 → reminder (skip if `PENDING_REVIEW`).
  2. For every assignment newly overdue (deadline passed, status ASSIGNED/IN_PROGRESS) → overdue notification to employee and manager (once per assignment).
  3. Delete expired password tokens older than 30 days.
- Reminders respect changed deadlines (new `dedupeKey` includes the deadline).

## 11. Dashboards data definitions

Define these in `dashboard.service.ts` so the same numbers appear everywhere.

- **Active learner:** ACTIVE user with ≥ 1 assignment started or completed in the last 90 days.
- **Completion rate:** `COMPLETED / (COMPLETED + FAILED + active assignments)` for assignments created in the selected period, excluding `REMOVED` and `CANCELLED`.
- **On-time completion rate:** completed with `completedAt <= deadline` over completed assignments that had a deadline. Use for the success metric (80% target).
- **KPI health (department):** for each active KPI × active employee, take the **latest cycle's** score status; show the share of ON_TRACK / AT_RISK / CRITICAL.
- **Team KPI heatmap:** rows = team members, columns = department KPIs, cell = latest score status (+ achievement %). Empty cell = "No score yet".
- **Employees with critical KPI and no training:** latest status CRITICAL for a KPI that has mapped courses, with no active or completed assignment since that score's cycle.
- **Avg assessment score:** mean of `bestScorePct` over COMPLETED assignments in the period.
- **Pass rate:** attempts passed / attempts graded.
- **Library usage:** views = `ContentProgress` rows; self-enrolled vs assigned split by `source`.

Default period filter: last 90 days; presets 30/90/365 and custom range. All dashboard endpoints accept `from`, `to`, `departmentId`, `managerId`.

## 12. Permissions summary (policy functions)

| Action | Employee | Manager | Admin |
|---|---|---|---|
| View own KPIs/scores/assignments | ✔ | ✔ | n/a (admin accounts have no personal KPIs or training pages) |
| View another user's data | ✘ | team only | ✔ |
| View KPI definitions | own department | own department | all |
| Create/edit users and departments | ✘ | ✘ | ✔ |
| Create/edit KPIs and exclusions | ✘ | own department | ✔ |
| Create/edit courses | ✘ | ✘ | ✔ |
| Enter and correct KPI results | ✘ | own team | ✔ |
| Edit the Google Sheet | by Google permissions | by Google permissions | by Google permissions |
| Browse library, self-enroll, take assessments | ✔ | ✔ | ✔ |
| Edit/remove assignments, reset attempts, add manual assignment | ✘ | team only | ✔ |
| Grade submissions | ✘ | team only | ✔ |
| View sync status/issues, run "Sync now", settings | ✘ | ✘ | ✔ |
| Send / resend welcome emails | ✘ | ✘ | ✔ |
| Org-wide dashboard and reports | ✘ | ✘ | ✔ |

Admin accounts are admin-only. They have no personal dashboard, KPIs, training or library pages, and no department. A person who is both an admin and a manager or employee uses two accounts with different emails (email is unique), each with its own row in the Users tab.

Implement every row as a unit-tested policy function. Route access is never decided by the client.

## 13. Audit log events

`SCORE_CHANGED_BY_SYNC`, `RESULT_DRAFT_SAVED`, `SCORE_RECORDED`, `SCORE_CORRECTED`, `KPI_CREATED_BY_SYNC`, `KPI_UPDATED_BY_SYNC`, `KPI_CREATED`, `KPI_UPDATED`, `KPI_ARCHIVED`, `KPI_RESTORED`, `KPI_COURSE_LINKED`, `KPI_COURSE_UNLINKED`, `KPI_EXCLUSION_ADDED`, `KPI_EXCLUSION_REMOVED`, `COURSE_PUBLISHED_BY_SYNC`, `COURSE_CREATED`, `COURSE_UPDATED`, `COURSE_PUBLISHED`, `COURSE_ARCHIVED`, `COURSE_RESTORED`, `COURSE_CONTENT_ADDED`, `COURSE_CONTENT_UPDATED`, `COURSE_CONTENT_ARCHIVED`, `COURSE_ASSESSMENT_UPDATED`, `COURSE_QUESTION_ADDED`, `COURSE_QUESTION_UPDATED`, `COURSE_QUESTION_ARCHIVED`, `ASSIGNMENT_CREATED_MANUAL`, `ASSIGNMENT_AUTO_CREATED`, `ASSIGNMENT_UPDATED`, `ASSIGNMENT_REMOVED`, `ATTEMPTS_RESET`, `SUBMISSION_GRADED`, `DEPARTMENT_CREATED`, `DEPARTMENT_RENAMED`, `DEPARTMENT_HEAD_CHANGED`, `DEPARTMENT_ARCHIVED`, `DEPARTMENT_RESTORED`, `USER_CREATED`, `USER_UPDATED`, `USER_DEACTIVATED`, `USER_REACTIVATED`, `USER_TRANSFERRED`, `USER_EMAIL_CHANGED`, `ROLE_CHANGED`, `SETTING_CHANGED`, `SYNC_RUN` (with summary), `SYNC_FORCED`. In-app department, user, KPI, course, and result writes store the human actor as `actorId`. Sync-originated events have `actorId = null` (or the admin who clicked "Sync now" in `reason`). Store `before`/`after` JSON for updates. The admin screen lists and filters the log.

## 14. Sheet sync

Full specification in `SHEET_SYNC.md`: tabs and columns, sync order, validation, safety stops, issue codes and the admin sync page. Business rules above are applied *by* the sync: scoring (§2, §4), auto-assignment (§5), deactivation (§8), impact (§9).

## 15. Changes while people are using the app (in-flight rules)

| What changes | What happens to someone mid-activity |
|---|---|
| App is deployed | Rolling deploy; sessions are stateless (JWT) so nobody is logged out; answers are already saved on the server; an open tab prompts "A new version is available, refresh" (see `RELEASE_MANAGEMENT.md` §13) |
| Course content link changed in the sheet | Employee gets the new link on next page load; viewed marks stay (content matched by course + position, same record updated) |
| Content item removed from the sheet | Item becomes inactive; progress recalculated on active items only; completed courses are unaffected |
| Course unpublished/archived while being taken | Existing assignments continue to completion; no new enrolments |
| Quiz questions edited in the sheet during an attempt | The attempt keeps the questions it started with (`questionIds`) and is graded on them |
| Pass mark setting changed | Applies to attempts started afterwards only |
| KPI target/threshold changed | Applies to scores synced afterwards; existing scores keep their snapshot |
| Manager changes the deadline | Employee's page shows the new deadline immediately; a notification is sent |
| Manager removes an assignment while the employee is in it | Employee's next save/submit returns `ASSIGNMENT_NOT_ACTIVE` with a clear message ("Your manager removed this training"); nothing crashes; viewed marks and attempts are kept for history |
| Employee set INACTIVE in the sheet while logged in | Their next request is rejected (status checked each request); open assignments are cancelled |
| Sync runs during a deploy | Sync works score by score in separate transactions and is idempotent; an interrupted run is simply repeated; the run lock expires after 15 minutes; `SYNC_PAUSED=true` can pause it for heavy migrations |
| Daily job runs during a deploy | Idempotent (`dedupeKey`), so a re-run never sends duplicates |
