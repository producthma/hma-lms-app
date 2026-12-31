# Business Rules

This is the **source of truth for behaviour**. Admins can write departments and users in the app. Managers and admins can write courses in the app. Managers and admins can write KPI definitions in the app, and managers and admins can change KPI course links. Personal KPI assignments and personal targets replace department exclusions. Managers can enter and correct KPI results for their own team, and admins can do this for every department. Employees only view. People enter the raw result, and the app calculates achievement and status. Sheet sync no longer applies, so in-app department, user, KPI, course, and result edits are not overwritten. Existing records, scores, and training stay. Implement these as pure functions and services with unit tests. FR numbers refer to the PRD.

## 1. Cycles (`src/server/lib/cycles.ts`)

- Frequency per KPI: `MONTHLY` or `QUARTERLY`.
- `cycleKey`: monthly `YYYY-MM` (e.g. `2026-12`); quarterly `YYYY-Qn` (e.g. `2026-Q4`). Quarters are calendar quarters.
- `cycleStart` / `cycleEnd` are computed in the configured timezone (default `Asia/Kolkata`) and stored as UTC instants.
- **Only ended cycles are processed:** a result is used only when its cycle has **ended** (`cycleEnd <= now`). A row for a cycle still in progress is ignored until the cycle ends (`CYCLE_NOT_ENDED`, informational), so partial-month figures never trigger training.
- There is no open/closed cycle. A correction keeps the score id and snapshot, recomputes status, and is audit-logged (§4).
- **Parsing:** `cycleKey` is monthly `YYYY-MM` or quarterly `YYYY-Qn`. `parseCycleKey` still normalises those keys.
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

Status bands stay for display: `ON_TRACK` at 100% or above, `AT_RISK` from the KPI `thresholdPct` up to but not including 100%, and `CRITICAL` below that threshold. The `thresholdPct` column stays. It no longer decides auto-assignment. A confirmed result **misses** when achievement is below 100% of the personal target snapshot. Achievement of exactly 100% is met, in both directions.

## 3. KPI management rules — FR-5 to FR-9

Managers can create and edit KPIs for their own department, and can link or unlink published courses on those KPIs. Admins can do this for every department. A manager outside the KPI department, and an employee, get 403. Duplicate links are refused. Employees only view. A link change affects everyone with an active assignment of that KPI. Archive keeps the KPI id and score history. Sheet sync no longer applies, so these edits are not overwritten.

- **Predefined templates (FR-5):** there is no separate template table in the app.
- **Creating/editing (FR-6, FR-7):** managers and admins create and edit KPIs in the app.
  - Changes to `target`, `thresholdPct`, rule fields apply **only to later scores**. Existing scores keep their snapshots and are not recalculated.
  - Changing `direction` or `frequency` of a KPI that already has scores is **rejected** with `KPI_LOCKED_FIELD`: add a new KPI row and archive the old one.
  - `status = ARCHIVED`: hidden from current views, kept in history, never triggers assignments.
- **Personal assignment (FR-8):** a person has a KPI only when an active `KpiAssignment` exists. The department KPI stays the definition (name, unit, frequency, direction). `personalTarget` is the benchmark. `Kpi.target` is the default for a new assignment and stays editable. Changing `Kpi.target` does not change anyone's personal target. Existing `KpiExclusion` rows stay; the app no longer writes them.
- **Personal targets on the KPI page:** `/admin/kpis/[id]` and `/manager/kpis/[id]` list everyone assigned that KPI, with person, personal target, and an edit control. An admin can edit anyone. A manager can edit only people on their own team; other people are shown read-only. The server returns 403 for anyone else. "Set everyone's target" asks for confirmation with the number of people it will change, then writes in one transaction. An admin bulk change covers everyone assigned. A manager bulk change covers only their own team. A personal-target change needs no reason, writes `KPI_PERSON_TARGET_UPDATED` with old and new values, and never rewrites past scores.
- **Who assigns:** an admin for anyone except admin accounts; a manager for people the Team screen shows (reports only, not themselves). Employees cannot. Only KPIs from the person's own department. Removing a personal KPI ends it going forward and keeps scores. A new hire, transfer, or new department KPI does **not** create assignments automatically.
- **Snapshot:** a new score stores the personal target as `targetAtTime`. Changing a personal target never rewrites past scores.
- **Employee changes department (FR-2d):** old scores stay with the old KPIs (`KpiScore.departmentId` is a snapshot). A transfer does **not** create assignments for the new department. An admin or manager assigns those KPIs explicitly.
- **Who can edit KPIs (FR-9):** a manager for their own department, and an admin for every department. Employees cannot edit. The app records the signed-in actor on each write.

## 4. KPI scores — FR-10 to FR-14

Managers and admins can enter a raw result in the app for one employee, KPI, and ended cycle, including a department cycle grid. A draft is stored separately and does not score or assign until it is confirmed. Nobody enters an achievement percent. The app calculates achievement and status with the existing scoring path. Sheet sync no longer applies, so a confirmed score is not overwritten from the sheet.

When a result is confirmed:
1. The score is stored for that employee, KPI, and ended cycle.
2. **New score:** snapshot `targetAtTime` from the person's active personal target, and `thresholdAtTime`, `directionAtTime`, `departmentId` from the KPI as it is now; compute `achievementPct` and `status` (§2). Result entry needs an active personal assignment.
3. **Existing score, value unchanged:** do nothing.
4. **Existing score, value changed:** a reason is required. Keep the stored snapshot, recompute `achievementPct` and `status` with it, write `AuditLog` `SCORE_CORRECTED` (before/after and reason). The employee-visible score reason stays on the score.
5. Run **auto-assignment** (§5) and **impact update** (§9) for this user + KPI.
6. Notify the employee that the result was recorded or corrected.
7. **Score reason after confirm:** after a score is confirmed, a manager or admin can save one reason for that score. The reason is stored on the confirmed score, is visible to the employee, and cannot be edited from the results screen. A confirmed score also counts as having a reason when an earlier correction stored one on `AuditLog` `SCORE_CORRECTED`. If both exist, the score note is shown once. Draft notes are never shown as reasons.

Employees see their scores as soon as a result is confirmed. A correction keeps the score id and snapshot, recomputes achievement and status from that snapshot, re-runs auto-assignment without duplicating an assignment, recomputes impact, and notifies the employee. Historical cycles still follow the existing staleness guard, so confirming an old cycle does not assign training again.

## 5. Auto-assignment engine (`autoAssign.service.ts`) — FR-15 to FR-20a

Triggered when a result is confirmed or corrected (section 4), inside the same transaction as the score write.

```
function runAutoAssign(score, tx):
  kpi = score.kpi
  user = score.user
  if kpi.status != ACTIVE or user.status != ACTIVE: return
  if no active personal assignment: return
  if score.achievementPct >= 100: return   // met, including equal to target

  // consecutiveCycles stays on the KPI and no longer gates assignment
  pick one course:
    linked published courses ordered by courseCode, then title
    else published library match (see below)
    else assign nothing and notify manager and admins in-app (KPI_NO_COURSE_FOUND)
  skip a course the person already has (any assignment that is not REMOVED or CANCELLED, including COMPLETED)
  at most one KPI_AUTO course per KPI per person per month (triggeringScore.cycleKey)
```

Rules:
- **Confirm:** evaluate the latest cycle, and only if it ended within the last 2 cycles.
- **Correction:** re-check the edited cycle, even if it is older than 2 cycles.
- **One course** per miss. Overload still warns above `overloadWarnAt` and does not block.
- **Library match:** published courses only. Score = count of shared normalised words between KPI name+description and the course title, tags, and category. Stop words are dropped. Highest score wins; ties break by `courseCode`. Score 0 means no match.
- **Score improves after edit:** if the person now meets the target, remove the KPI_AUTO course for that month only when it is still `ASSIGNED` and `startedAt` is empty. Audit `ASSIGNMENT_REMOVED` with reason `KPI target met after score correction`. If they now miss and have no course for that month, assign one. Never change or remove a course that has started or finished.
- Admins link and unlink courses on the KPI page.
- A course the person already has is not assigned again. Already has means any assignment that is not Cancelled or Removed, including Completed.
- **Overload warning (FR-20a):** `activeCount(user) > overloadWarnAt` (default 5) → manager dashboard shows a warning badge on that employee and in the action list. Computed on read, no stored flag.

### Manager edits (FR-19)

A manager can, for **assignments of active people in their own department, including themselves**:
- change the deadline (must be today or later; notify employee `ASSIGNMENT_UPDATED`),
- change the course (implemented as: remove the old assignment with reason `"Replaced"` and create a new `MANAGER` assignment),
- add extra training manually (`source = MANAGER`, `assignedById`),
- remove an assignment: `reason` **required**; status → `REMOVED`, `removedAt`, `removedReason`; audit `ASSIGNMENT_REMOVED`; notify employee.
- Mandatory flag can be toggled.
- A manager request for anyone outside their department is rejected with 403.
- Admin can assign to all active employees, all active managers, or chosen individuals, and can do the other assignment actions for anyone.

Each assignment keeps its `source` and `triggeringKpiId` (FR-20).

## 6. Library and self-enrollment — FR-21 to FR-25

- Admins and managers can create a draft course and edit its title, description, category, tags, duration, content links, assessment, and quiz questions in the app. Employees only view published courses in the library. The library lists only `PUBLISHED` courses to everyone logged in; admins and managers also see DRAFT/ARCHIVED in the catalogue.
- Content items are **links** (YouTube, Google Drive, PDF URL, etc.), not uploaded files. The player embeds where possible (YouTube, Drive preview) and otherwise opens the link in a new tab. Because embedded content cannot be tracked, the employee clicks **Mark as viewed** per item.
- **Self-enroll (FR-24):** creates `Assignment {source: SELF, deadline: null, mandatory: false}`. Blocked if an active assignment exists for that course (just open the existing one).
- Archiving a course: existing active assignments continue; no new assignments or enrollments.
- A course can only be PUBLISHED if it has **at least one content item and an assessment**. A QUIZ needs at least 1 active question; every question needs ≥ 2 options and a valid correct option. An in-app publish is refused for the same reasons. If a later edit removes the last content or valid assessment, a published course returns to `DRAFT`.
- Content stays as links. Content ids stay stable when items are reordered, so viewed marks survive. Deactivating content keeps the id and progress.
- Changing a quiz question that an attempt already served keeps the original question id and text for that attempt. The edited question is stored as a new question. Attempts store the ids of the questions they served (`questionIds`) so past and in-progress results stay valid.
- Archive keeps the course id and existing assignments. Archive does not delete the course.
- Only an admin can permanently delete a course. Managers can edit courses and cannot see or use delete. A hand-crafted delete request from a manager or employee is 403.
- A course can be deleted only when nobody has started it: there are no assignments, or every assignment is untouched (`ASSIGNED`, no `startedAt`, no progress, no attempts or submissions, never viewed content). Removed or cancelled assignments count as history and block delete. If any assignment is in progress, completed, failed, overdue with progress, or has quiz attempts, submissions, or reviews, nothing is deleted. The admin sees the counts and is told to archive the course instead.
- An allowed delete removes, in one transaction, the untouched assignments and the notifications that point at them, content items, the assessment, quiz questions and options, KPI links, and the course. Existing audit events stay. The delete writes `COURSE_DELETED` with a snapshot of the code, title, status, and the counts removed.
- Delete does not run auto-assignment. After the course and its KPI links are gone, auto-assign cannot pick that course again. A later miss may assign a different remaining published course.
- Course page shows "supports KPIs: ..." derived from `KpiCourseMapping` (**[Decision]** KPI names are visible to everyone because they are not sensitive; scores are).
- Recommendations for the employee dashboard: published courses mapped to the employee's KPIs that are currently `AT_RISK` or `CRITICAL`, not already actively assigned, max 5.

## 7. Training progress and completion — FR-26 to FR-31

**Content progress:** employee marks/opens each content item → `ContentProgress` row. `progressPct = viewedItems / totalActiveItems * 100` (only `active` content items count; a content item deactivated in the app is set inactive, never deleted, so existing progress stays valid). Opening the first item moves status `ASSIGNED → IN_PROGRESS` and sets `startedAt`.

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

Admins can create and edit users and departments in the app. Sheet sync no longer applies, so those edits are not overwritten. The Admin area also offers **Resend welcome email**. Departments are archived, not deleted, and keep their ids. A department head must be an active manager in that department.

**Add (FR-2a):** a new row with a new `email` creates an ACTIVE user with no password and **does not email them yet**: welcome emails are **held until an admin sends them** (setting `welcomeEmailsMode`, default `HOLD`). On the Users page the admin presses **Send welcome emails** (all pending users, or selected ones); emails are sent throttled (default 20 per minute), each with a fresh set-password link valid 7 days from sending, and `User.welcomeSentAt` is recorded. "Pending" = ACTIVE, no password set, `welcomeSentAt` empty. Resending to one user is always possible. They automatically get their department's KPIs.
- Validation (row error if violated): `EMPLOYEE` needs `department` and `managerEmail`; `MANAGER` needs `department`; email unique (case-insensitive); manager must be an ACTIVE `MANAGER`/`ADMIN`, normally the department head.
- A new `MANAGER` becomes department head only if the `Departments` tab lists them in `managerEmail`.

**Remove (FR-2b, FR-2c):** an admin sets `status = INACTIVE`. Never delete the row.
1. If the user is a manager with ACTIVE reports still pointing at them, deactivation is refused until the reports are reassigned.
2. If the user is a department head, deactivation is refused until a new head is set.
3. Otherwise: `status = INACTIVE`, `deactivatedAt = now`.
4. All their active assignments → `CANCELLED` (history kept).
5. They drop out of active team counts, dashboards, overload checks, reminders and aggregates. Their history stays in reports when "include former employees" is ticked.
6. Active sessions stop working (the session callback checks status).
7. Audit `USER_DEACTIVATED`. The manager of the person gets an in-app notification.

**Reactivate:** set `status = ACTIVE` again; assignments are **not** restored.

**Email change:** an admin can change a user's email in place (history stays; audit `USER_EMAIL_CHANGED`; all admins notified; the person signs in with the new email).
**Permanent delete:** not available in v1 (history is retained). A GDPR-style erasure would be a manual, documented database operation.

**Transfer (FR-2d):** an admin changes `department` and/or manager.
- Existing auto-assignments tied to the old department's KPIs stay (manager can remove them).
- The new department's active KPIs apply to later scores.
- Audit `USER_TRANSFERRED`.

**Role change:** an admin changes `role`. Every role change writes a `ROLE_CHANGED` audit entry and **alerts all admins** (in-app + email) with who changed to what. Demoting a MANAGER with active reports or who heads a department is refused until those are reassigned.

## 9. Impact tracking — FR-32, FR-33

`ImpactRecord` exists only for **KPI-linked** assignments (`source = KPI_AUTO`, or a `MANAGER` assignment explicitly tied to a KPI).

- **Created** when the assignment becomes `COMPLETED`: `baselineScoreId` = the `triggeringScoreId` (if null, the latest score for that KPI before completion), `baselineAchievementPct` copied from it.
- **Updated on every score created or corrected** for (user, kpi): find impact records for that user+KPI whose `completedAt < cycleEnd of the new score's cycle` and which have empty slots:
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
| KPI_SCORE_RECORDED | employee | in-app (+email if opted in) | a result is confirmed or corrected |
| KPI_NO_COURSE_FOUND | manager and admins | in-app | a miss found no course to assign |
| SYNC_FAILED | admins | in-app + email | historical type. New syncs are not run |
| WELCOME | new user | email | admin presses "Send welcome emails" (held by default, throttled) |
| ROLE_CHANGED_ALERT | all admins | in-app + email | an admin changes anyone's role |

- **Email preference (FR-36):** `User.emailNotifications` can turn off emails for non-critical types (`KPI_SCORE_RECORDED`, `ASSIGNMENT_UPDATED`, reminders, `ASSESSMENT_RESULT`). **Critical** (always emailed): `WELCOME`, `ASSIGNMENT_CREATED` (mandatory ones), `ASSIGNMENT_OVERDUE`, `SUBMISSION_PENDING_REVIEW`, `TRAINING_FAILED`.
- **Dedupe** via `dedupeKey` (e.g. `REMINDER_7D:{assignmentId}:{deadline}`); the daily job is idempotent.
- **Daily job (08:00 local):**
  1. For every active assignment with a deadline where `daysUntilDeadline` is 7 or 1 → reminder (skip if `PENDING_REVIEW`).
  2. For every assignment newly overdue (deadline passed, status ASSIGNED/IN_PROGRESS) → overdue notification to employee and manager (once per assignment).
  3. Delete expired password tokens older than 30 days.
- Reminders respect changed deadlines (new `dedupeKey` includes the deadline).
- Admins can send one test email from Settings to a typed address. The message names `APP_ENV`, `SMTP_FROM`, and the time. This send works in staging and skips the allow-list for that address only. It is limited to 5 per hour per admin and audited as `EMAIL_TEST`.

## 11. Dashboards data definitions

Define these in `dashboard.service.ts` so the same numbers appear everywhere.

- **Active learner:** ACTIVE user with ≥ 1 assignment started or completed in the last 90 days.
- **Completion rate:** `COMPLETED / (COMPLETED + FAILED + active assignments)` for assignments created in the selected period, excluding `REMOVED` and `CANCELLED`.
- **On-time completion rate:** completed with `completedAt <= deadline` over completed assignments that had a deadline. Use for the success metric (80% target).
- **KPI health (department):** for each active KPI × active employee, take the **latest cycle's** score status; show the share of ON_TRACK / AT_RISK / CRITICAL.
- **Team KPI heatmap:** default rows = department KPIs, columns = team members, cell = latest score status (+ achievement %). Empty cell = dash with "No score yet". A toggle can flip rows to team members.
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
| Create/edit KPIs | ✘ | own department | ✔ |
| Assign personal KPIs and edit personal targets | ✘ | own team, not self | ✔ |
| Create/edit courses | ✘ | ✔ | ✔ |
| Permanently delete a course | ✘ | ✘ | ✔ |
| Enter and correct KPI results | ✘ | own team, not self | ✔ |
| Change departments, users, KPIs, courses, or results in the sheet | ✘ | ✘ | ✘ |
| Browse library, self-enroll, take assessments | ✔ | ✔ | ✔ |
| Edit/remove assignments, reset attempts, add manual assignment | ✘ | own department | ✔ |
| Grade submissions | ✘ | team only | ✔ |
| Change settings | ✘ | ✘ | ✔ |
| Send a test email | ✘ | ✘ | ✔ |
| Send / resend welcome emails | ✘ | ✘ | ✔ |
| Org-wide dashboard and reports | ✘ | ✘ | ✔ |

Admin accounts are admin-only. They have no personal dashboard, KPIs, training or library pages, and no department. A person who is both an admin and a manager or employee uses two accounts with different emails (email is unique), each with its own row in the Users tab.

Implement every row as a unit-tested policy function. Route access is never decided by the client.

## 13. Audit log events

`RESULT_DRAFT_SAVED`, `SCORE_RECORDED`, `SCORE_CORRECTED`, `KPI_CREATED`, `KPI_UPDATED`, `KPI_ARCHIVED`, `KPI_RESTORED`, `KPI_COURSE_LINKED`, `KPI_COURSE_UNLINKED`, `KPI_EXCLUSION_ADDED`, `KPI_EXCLUSION_REMOVED`, `KPI_PERSON_ASSIGNED`, `KPI_PERSON_REASSIGNED`, `KPI_PERSON_TARGET_UPDATED`, `KPI_PERSON_ENDED`, `COURSE_CREATED`, `COURSE_UPDATED`, `COURSE_PUBLISHED`, `COURSE_ARCHIVED`, `COURSE_RESTORED`, `COURSE_DELETED`, `COURSE_CONTENT_ADDED`, `COURSE_CONTENT_UPDATED`, `COURSE_CONTENT_ARCHIVED`, `COURSE_ASSESSMENT_UPDATED`, `COURSE_QUESTION_ADDED`, `COURSE_QUESTION_UPDATED`, `COURSE_QUESTION_ARCHIVED`, `ASSIGNMENT_CREATED_MANUAL`, `ASSIGNMENT_BULK_CREATED`, `ASSIGNMENT_AUTO_CREATED`, `ASSIGNMENT_UPDATED`, `ASSIGNMENT_REMOVED`, `ATTEMPTS_RESET`, `SUBMISSION_GRADED`, `DEPARTMENT_CREATED`, `DEPARTMENT_RENAMED`, `DEPARTMENT_HEAD_CHANGED`, `DEPARTMENT_ARCHIVED`, `DEPARTMENT_RESTORED`, `USER_CREATED`, `USER_UPDATED`, `USER_DEACTIVATED`, `USER_REACTIVATED`, `USER_TRANSFERRED`, `USER_EMAIL_CHANGED`, `ROLE_CHANGED`, `SETTING_CHANGED`, `EMAIL_TEST`. Earlier sync events stay in the log as history: `SCORE_CHANGED_BY_SYNC`, `KPI_CREATED_BY_SYNC`, `KPI_UPDATED_BY_SYNC`, `COURSE_PUBLISHED_BY_SYNC`, `SYNC_RUN`, `SYNC_FORCED`. In-app department, user, KPI, course, and result writes store the human actor as `actorId`. Store `before`/`after` JSON for updates. The admin screen lists and filters the log.

## 14. Sheet sync

Sheet sync code is removed. Departments, users, KPIs, courses, and results are written in the app. Existing `SyncRun` and `SyncIssue` rows stay as history. Tables and columns are not dropped. Recovery uses database backups, which replace the sheet. `SHEET_SYNC.md` records the cleanup.

## 15. Changes while people are using the app (in-flight rules)

| What changes | What happens to someone mid-activity |
|---|---|
| App is deployed | Rolling deploy; sessions are stateless (JWT) so nobody is logged out; answers are already saved on the server; an open tab prompts "A new version is available, refresh" (see `RELEASE_MANAGEMENT.md` §13) |
| Course content link changed in the app | Employee gets the new link on next page load; viewed marks stay |
| Content item deactivated in the app | Item becomes inactive; progress recalculated on active items only; completed courses are unaffected |
| Course unpublished/archived while being taken | Existing assignments continue to completion; no new enrolments |
| Quiz questions edited in the app during an attempt | The attempt keeps the questions it started with (`questionIds`) and is graded on them |
| Pass mark setting changed | Applies to attempts started afterwards only |
| KPI target/threshold changed | Applies to later scores; existing scores keep their snapshot |
| Manager changes the deadline | Employee's page shows the new deadline immediately; a notification is sent |
| Manager removes an assignment while the employee is in it | Employee's next save/submit returns `ASSIGNMENT_NOT_ACTIVE` with a clear message ("Your manager removed this training"); nothing crashes; viewed marks and attempts are kept for history |
| Employee set INACTIVE in the app while logged in | Their next request is rejected (status checked each request); open assignments are cancelled |
| Daily job runs during a deploy | Idempotent (`dedupeKey`), so a re-run never sends duplicates |
