# API Specification

Base path `/api`. Admins can create and edit departments, users, and courses. Managers and admins can create and edit KPIs and assign personal KPIs. Admins can link and unlink KPI courses. Managers can enter and correct raw KPI results for their own team, and admins can do this for every department. Score reads stay calculated by the app. Sheet sync is removed, so in-app writes are not overwritten. All endpoints require authentication except those marked **public**. Envelope, error codes and pagination are defined in `ARCHITECTURE.md` section 6. Roles: **E** employee, **M** manager (scoped to own team/department), **A** admin. "Self" means the authenticated user.

Every handler: authenticate → Zod-validate → call service → return envelope. Authorization lives in services/policies (see `BUSINESS_RULES.md` section 12).

## 1. Auth

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/auth/[...nextauth]` | public | NextAuth credentials login |
| POST | `/auth/forgot-password` | public | Body `{email}`; always returns 200 (no user enumeration); rate limited |
| POST | `/auth/reset-password` | public | Body `{token, password}`; works for RESET and WELCOME tokens; password min 10 chars |
| POST | `/auth/change-password` | E M A | Body `{currentPassword, newPassword}` |
| GET | `/me` | E M A | Profile, role, department, manager, unread notification count |
| PATCH | `/me` | E M A | `{name?, emailNotifications?}` |

## 2. Users and departments

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/users` | A (M: own team) | Filters `q, role, departmentId, managerId, status, welcomePending`; `includeInactive=true` |
| POST | `/users` | A | Creates an ACTIVE user with no password. Admin accounts have no department. |
| GET | `/users/:id` | A, M(team), self | |
| PATCH | `/users/:id` | A | `{name?, email?, role?, departmentId?, managerId?, jobTitle?, employeeCode?}`. Role change alerts admins. A save that leaves no active admin is refused. |
| POST | `/users/:id/deactivate` | A | Blocks login, cancels open assignments, keeps history. Refused if the person has active reports, heads a department, or is the last active admin. |
| POST | `/users/:id/reactivate` | A | Sets the user ACTIVE. Assignments are not restored. |
| POST | `/users/welcome-emails/send` | A | Body `{userIds?: string[]}` (default: all pending users). Queues throttled sends (`welcomeEmailsPerMinute`); creates a fresh WELCOME token for each; sets `welcomeSentAt`; returns counts |
| POST | `/users/:id/resend-welcome` | A | Only for users with no password set yet; sends immediately, regardless of hold mode |
| GET | `/departments` | E M A | Includes head and status |
| POST | `/departments` | A | Body `{name}`. Create the department first, then add a manager and set the head. |
| PATCH | `/departments/:id` | A | `{name?, managerId?, status?}`. Head must be an active manager in that department. `ARCHIVED` keeps the id and refuses while active people remain. |

## 3. KPIs

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/kpis` | E M A | E and M: own department's KPIs; A: any (`departmentId` filter); `status` filter |
| POST | `/kpis` | M A | Create a KPI. A manager can create only in their own department. |
| GET | `/kpis/:id` | E M A | Definition, rule, mapped courses, exclusions (M/A only) |
| PATCH | `/kpis/:id` | M A | Edit or archive. Target, threshold, and rule changes apply only to later scores. Direction and frequency stay locked once scores exist. Archive keeps the id. |
| POST | `/kpis/:id/courses` | M(own department) A | Link a published course. Returns `{affectedCount}` for people with an active assignment. Duplicate links are refused. |
| DELETE | `/kpis/:id/courses/:courseId` | M(own department) A | Remove a course link. Returns `{affectedCount}`. |
| POST | `/kpis/:id/exclusions` | M A | Refused. Personal assignments replaced exclusions. |
| DELETE | `/kpis/:id/exclusions/:userId` | M A | Refused. Personal assignments replaced exclusions. |
| GET | `/users/:id/kpis` | self, M(team), A | Personal assignments and month/quarter history |
| POST | `/users/:id/kpis` | M(team, not self) A | `{kpiId, personalTarget?}`. Default target is `Kpi.target`. |
| PATCH | `/users/:id/kpis/:kpiId` | M(team, not self) A | `{personalTarget}`. Does not rewrite past scores. No reason is required. Writes `KPI_PERSON_TARGET_UPDATED` with old and new values. |
| PATCH | `/kpis/:id/personal-targets` | M(own department) A | `{personalTarget}`. Sets personal targets in one transaction. An admin changes everyone assigned this KPI. A manager changes only their own team. Returns `{changed}`. Does not rewrite past scores. |
| DELETE | `/users/:id/kpis/:kpiId` | M(team, not self) A | Ends the assignment. Scores stay. |

## 4. Scores (calculated from the raw result)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/scores` | self, M(team), A | Filters `userId, kpiId, cycleKey, from, to, departmentId` |
| GET | `/results` | M A | Cycle grid of raw values, drafts, and confirmed scores |
| POST | `/results` | M A | Save a draft or confirm one raw result. Confirm calculates achievement and status. Correcting a confirmed score needs `reason`. |
| POST | `/results/reason` | M A | Save the employee-visible reason for a confirmed score. Drafts cannot take a reason. A saved reason cannot be replaced from this endpoint. An earlier `SCORE_CORRECTED` reason also counts as already saved. |
| POST | `/results/grid` | M A | Save or confirm a department cycle grid. Each changed confirmed cell needs its own `reason`. |
| GET | `/scores/grid` | M A | Query `cycleKey, departmentId?`; read-only team × KPI grid for the heatmap (latest status + achievement %) |
| GET | `/scores/history` | self, M(team), A | Query `userId, kpiId`; series with target/threshold snapshots and the confirmed reason. The reason is the score note, or the latest earlier correction reason when the note is empty. An employee gets 403 for anyone else's history. Draft notes are not returned. |

There is **no** endpoint to create, edit or import scores.

## 5. Courses and library (read-only; managed in the sheet) (FR-21 to FR-25)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/library` | E M A | PUBLISHED only. Filters `q, category, skill, format, durationMax, kpiId, departmentId`, sort `title/newest/duration`. Each item includes the caller's own status (`NOT_STARTED/IN_PROGRESS/COMPLETED`) |
| GET | `/library/:courseId` | E M A | Content list (titles, types and links), assessment summary (no answers), supported KPIs, caller's status |
| GET | `/courses` | M A | Catalogue, all statuses |
| POST | `/courses` | M A | Create a draft course |
| GET | `/courses/:id` | M A | Contents, assessment, mapped KPIs |
| PATCH | `/courses/:id` | M A | Edit details, publish, archive, or restore. Publish needs content and a valid assessment. Archive keeps the id and assignments. |
| DELETE | `/courses/:id` | A | Permanently delete an unused course. Body `{courseCode}` must match. Managers and employees get 403. Refused with `COURSE_IN_USE` when any assignment has been started. |
| POST | `/courses/:id/contents` | M A | Add a content link |
| PATCH | `/courses/:id/contents/:contentId` | M A | Edit, reorder, or deactivate a content link. The content id stays the same. |
| PATCH | `/courses/:id/assessment` | M A | Create or edit the quiz or submission assessment |
| POST | `/courses/:id/questions` | M A | Add a quiz question |
| PATCH | `/courses/:id/questions/:questionId` | M A | Edit or deactivate a question. A question already served in an attempt is kept, and the edit becomes a new question. |

Course content items are **links**; there is no content upload or file-serving endpoint for course material.

## 6. Assignments and training (FR-15 to FR-20, FR-26 to FR-31)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/assignments` | self, M(department), A | Filters `userId, courseId, status, source, kpiId, overdue=true, from, to`. Response adds derived `isOverdue`, `progressPct`, `isLate` |
| GET | `/assignments/mine` | E M A | Shortcut for self |
| POST | `/assignments` | M(department) A | Manual assignment: `{userId?, userIds?, target?, courseId, deadline?, mandatory?, kpiId?}`. Admin targets: `ALL_EMPLOYEES`, `ALL_MANAGERS`, `INDIVIDUALS`. Manager targets: `DEPARTMENT`, `INDIVIDUALS`. Anyone outside a manager's department is 403. Response includes `assigned` and `skipped`. |
| POST | `/assignments/self-enroll` | E M A | `{courseId}` (FR-24) |
| GET | `/assignments/:id` | self, M(department), A | Includes contents with per-item viewed flag, attempts summary |
| PATCH | `/assignments/:id` | M(department) A | `{deadline?, mandatory?}` |
| POST | `/assignments/:id/remove` | M(department) A | `{reason}` required |
| POST | `/assignments/:id/swap-course` | M(department) A | `{newCourseId, reason?}` (remove + create) |
| POST | `/assignments/:id/reset-attempts` | M(department) A | Only when FAILED or attempts exhausted |
| POST | `/assignments/:id/contents/:contentId/viewed` | self | Marks content viewed; updates status/progress |
| POST | `/assignments/:id/attempts` | self | Starts an attempt; returns questions (without answers), shuffled; error if locked/no attempts |
| PATCH | `/attempts/:id/answers` | self | Autosave of quiz answers (`{answers}`), idempotent; rejected if the attempt is submitted/expired |
| POST | `/attempts/:id/submit` | self | QUIZ: `{answers:{[questionId]:optionId}}`; SUBMISSION: `{text?}` + optional file upload (multipart) |
| GET | `/files/:key` | self, M(team), A | Auth-checked download with Range support; **used only for submission files** |
| GET | `/attempts/:id` | self, M(team), A | Result view per rules in business rules §7 |
| GET | `/reviews` | M(team) A | Submissions with status SUBMITTED |
| POST | `/attempts/:id/grade` | M(team) A | `{scorePct, feedback?}` |

## 7. Dashboards and reports (section 5 of the PRD)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/dashboard/employee` | self (EMPLOYEE or MANAGER only; ADMIN gets 403) | KPI summary with trends, my trainings, deadlines/overdue, history, impact, recommendations |
| GET | `/dashboard/employee/:userId` | M(team), A | Same payload for drill-down (manager sees the employee's view) |
| GET | `/dashboard/manager` | M A(as manager via `managerId`) | Heatmap, training status counts, action list, overload warnings, team impact |
| GET | `/dashboard/admin` | A | Org summary, KPI health by department, completion, overdue/failed, course performance, library usage |
| GET | `/reports/:type` | A | `type`: `training-completion`, `kpi-health`, `course-performance`, `overdue-failed`, `impact`, `library-usage`. Filters `from,to,departmentId,managerId,includeInactive`. `?format=json|csv|xlsx` |
| GET | `/audit-log` | A | Filters `action, entityType, actorId, from, to` |

## 8. Notifications and settings

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/whats-new` | E M A | Release notes for versions newer than the user's `lastSeenVersion`, plus current `APP_VERSION` |
| POST | `/me/seen-version` | E M A | Stores `lastSeenVersion` after the user dismisses the "What's new" prompt |
| GET | `/notifications` | self | Paginated; `unread=true` |
| POST | `/notifications/read` | self | `{ids[]}` or `{all:true}` |
| GET | `/settings` | A | |
| PUT | `/settings/:key` | A | Validates by key (passPct 1–100, overloadWarnAt ≥ 1, etc.); audited |
| POST | `/settings/test-email` | A | Body `{to}`. Sends one test message to that address only. Works in every `APP_ENV`, including staging, and skips the staging allow-list for this action. Limited to 5 sends per hour per admin. Audited as `EMAIL_TEST`. Provider errors are returned without SMTP secrets. |
| POST | `/cron/daily` | secret | `Authorization: Bearer $CRON_SECRET`; idempotent |
| POST | `/sync/scores/:id/auto-assign` | A | Re-runs auto-assign and impact for one score. This is not a sheet sync endpoint |

## 9. Representative payloads

**GET `/scores/history?userId=cku1&kpiId=ckp1`**
```json
{ "data": [
  { "cycleKey": "2026-11", "value": 82, "target": 100, "thresholdPct": 80, "achievementPct": 82.0, "status": "AT_RISK" },
  { "cycleKey": "2026-12", "value": 62.5, "target": 100, "thresholdPct": 80, "achievementPct": 62.5, "status": "CRITICAL" }
] }
```

**Common `BUSINESS_RULE` detail codes** (use these exact strings): `ASSIGNMENT_ALREADY_ACTIVE`, `ASSESSMENT_LOCKED`, `NO_ATTEMPTS_LEFT`, `ATTEMPT_IN_PROGRESS`, `ATTEMPT_EXPIRED`, `ASSIGNMENT_NOT_ACTIVE`, `COURSE_IN_USE`. Historical sync issue codes stay on existing `SyncIssue` rows.
