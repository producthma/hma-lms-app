# Google Sheets One-Way Sync

The Google Sheet is still synced. Admins can create and edit departments, users, and courses in the app. Managers and admins can create and edit KPI definitions and exclusions, and admins can change KPI course links. Managers and admins can also enter and correct raw KPI results in the app. Sync is still on, so the next sync can overwrite those edits, including a confirmed result when the sheet has a different final value for the same employee, KPI, and cycle. Course sync still matches a course by course code, content by course code and position, and a question by course code and question number, so a reorder or a replaced question can be overwritten. The web app never writes to the sheet. Nobody enters a score percent; achievement and status are calculated from the raw result.

**What stays in the app only (never in the sheet):** assignments, content progress, quiz/submission attempts, grades, impact records, notifications, audit log, passwords, personal settings. Managers still edit assignments (deadline, remove, reset attempts) and grade submissions in the app.

```
Google Sheet (master)  ──read-only──►  Sync job  ──►  PostgreSQL  ──►  Web app
                                          │
                                          └─► scoring (achievement %, status) ─► auto-assign ─► impact
```

## 1. Access and configuration

- A Google Cloud **service account** with the Sheets API enabled, scope `https://www.googleapis.com/auth/spreadsheets.readonly`.
- Share the sheet with the service account's email as **Viewer**. (The app cannot edit the sheet even by mistake.)
- Env vars: `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` (with `\n` handling), `SYNC_INTERVAL_MINUTES` (default 10).
- Library: `googleapis`. Read all tabs with a single `spreadsheets.values.batchGet` using `valueRenderOption=UNFORMATTED_VALUE` and `dateTimeRenderOption=FORMATTED_STRING`.
- Put the sheet access behind a `SheetReader` interface so tests can use a fake reader (an in-memory object of tabs → rows).

## 2. When sync runs

| Trigger | Details |
|---|---|
| Schedule | Platform cron calls `POST /api/cron/sync` every `SYNC_INTERVAL_MINUTES` (secret-protected, same `CRON_SECRET`) |
| Manual | Admin clicks **Sync now** (`POST /api/sync/run`); rate limit 1 per minute |
| Concurrency | Only one run at a time (`SyncRun.status = RUNNING` lock; a lock older than 15 minutes is considered stale) |

## 3. Sheet layout

One tab per entity. Row 1 = headers (exact names below, case-insensitive, trimmed; column order does not matter; extra columns are ignored so people can add notes). Row 2 onward = data. Empty rows are skipped. Rows whose first key column starts with `#` are treated as comments and skipped.

### Tab `Departments`
| Column | Required | Notes |
|---|---|---|
| `name` | ✔ key | Unique |
| `managerEmail` | ✔ | The department head; must exist in `Users` with role MANAGER and status ACTIVE |

### Tab `Users`
| Column | Required | Notes |
|---|---|---|
| `email` | ✔ key | Lowercased on read; unique |
| `name` | ✔ | |
| `role` | ✔ | `EMPLOYEE`, `MANAGER`, `ADMIN` |
| `department` | ✔ for EMPLOYEE/MANAGER | Must match `Departments.name` |
| `managerEmail` | ✔ for EMPLOYEE | Must be an ACTIVE MANAGER/ADMIN |
| `jobTitle` | | |
| `employeeCode` | recommended | Unique if provided. **If present it is the person's stable identity:** a row whose `employeeCode` matches an existing user but whose `email` differs updates that user's email in place (history kept, audited, admins notified). Same email with a different code is rejected (`EMPLOYEE_CODE_MISMATCH`) |
| `status` | ✔ | `ACTIVE` or `INACTIVE` (this is how someone is "removed") |

### Tab `KPIs`
| Column | Required | Notes |
|---|---|---|
| `department` | ✔ key part 1 | |
| `kpiName` | ✔ key part 2 | Unique within a department |
| `description` | | |
| `unit` | ✔ | e.g. `%`, `hours`, `count` |
| `direction` | ✔ | `HIGHER_IS_BETTER` / `LOWER_IS_BETTER` |
| `target` | ✔ | Number > 0 |
| `thresholdPct` | ✔ | Integer 1–99; achievement % below this = CRITICAL and triggers training |
| `frequency` | ✔ | `MONTHLY` / `QUARTERLY` |
| `consecutiveCycles` | | Default 1 |
| `deadlineDays` | | Default 30 |
| `mandatory` | | `TRUE`/`FALSE`, default TRUE |
| `weight` | | Optional, informational |
| `status` | ✔ | `ACTIVE` / `ARCHIVED` |

### Tab `Courses`
| Column | Required | Notes |
|---|---|---|
| `courseCode` | ✔ key | Unique, stable (e.g. `CS-101`). Never reuse a code for another course |
| `title` | ✔ | |
| `description` | | |
| `category` | ✔ | |
| `skillTags` | | Separated by `;` |
| `durationMinutes` | | |
| `status` | ✔ | `DRAFT` / `PUBLISHED` / `ARCHIVED` |
| `assessmentType` | ✔ when PUBLISHED | `QUIZ` or `SUBMISSION` |
| `assessmentInstructions` | | For SUBMISSION: what the employee must submit |
| `maxAttempts` | | Default 3 |
| `timeLimitMinutes` | | Optional |

### Tab `CourseContent`
| Column | Required | Notes |
|---|---|---|
| `courseCode` | ✔ | |
| `position` | ✔ | Integer ≥ 1; (`courseCode`, `position`) is the key |
| `type` | ✔ | `VIDEO`, `DOCUMENT`, `LINK` |
| `title` | ✔ | |
| `url` | ✔ | Link to the content (YouTube, Google Drive share link, PDF URL, etc.). Make sure the audience can open it (domain-restricted Drive links work if employees use company Google accounts) |

### Tab `QuizQuestions` (only for courses with `assessmentType = QUIZ`)
| Column | Required | Notes |
|---|---|---|
| `courseCode` | ✔ | |
| `questionNo` | ✔ | Integer; (`courseCode`, `questionNo`) is the key |
| `question` | ✔ | |
| `optionA` … `optionF` | A and B required | Up to 6 options |
| `correctOption` | ✔ | Letter `A`–`F`; must refer to a non-empty option |
| `points` | | Default 1 |

### Tab `KpiCourseLinks`
| Column | Required | Notes |
|---|---|---|
| `department` | ✔ | |
| `kpiName` | ✔ | |
| `courseCode` | ✔ | The course auto-assigned when this KPI triggers |

### Tab `KpiExclusions` (optional)
`employeeEmail`, `department`, `kpiName`, `reason`: excludes one employee from one KPI (FR-8).

### Tab `Actuals` (KPI results)
| Column | Required | Notes |
|---|---|---|
| `employeeEmail` | ✔ | |
| `kpiName` | ✔ | Resolved within the **employee's department** |
| `cycleKey` | ✔ | Monthly `2026-12`; quarterly `2026-Q4`. Must match the KPI's frequency |
| `value` | ✔ | The raw measured result in the KPI's unit (not a percentage of target unless the unit is `%`) |
| `department` | | Optional. The department whose KPI this result belongs to (use it for late results after a transfer). Default: the employee's current department |
| `final` | ✔ | `TRUE` when the result has been checked and is confirmed. **Only `TRUE` rows are processed**; `FALSE` or blank rows are ignored (reported as info). Set it only after the value is verified |
| `note` | | |

Key = (`employeeEmail`, resolved KPI, `cycleKey`), where the KPI is found from `department` (if given) or else the employee's current department, plus `kpiName`. The **app calculates achievement % and status** from `value`, the KPI target, threshold and direction (see `BUSINESS_RULES.md` §2). People only supply the raw result.

**Sheet-hygiene tips to include in the admin help page**
- Format the `cycleKey` column as **Plain text**, otherwise Sheets turns `2026-12` into a date. The parser also accepts a real date for monthly KPIs (first of that month) and a serial number, but plain text is safest.
- Set `final` to TRUE only after the figure has been checked; leave it FALSE or blank while a value is a draft.
- Use data-validation dropdowns for `role`, `status`, `direction`, `frequency`, `type`, `assessmentType`.
- Do not rename tabs or header cells. Do not delete a row to remove something; set its `status` instead.

## 4. Sync algorithm

```
runSync(trigger, actor?):
  1. Acquire lock → create SyncRun(RUNNING).
  2. Read all tabs. For each tab: check required headers. Missing header → tab marked FAILED (issue TAB_HEADER_MISSING), tab skipped, run result PARTIAL.
  3. Parse + validate every row into typed objects. Collect SyncIssue per bad row (tab, rowNumber, key, code, message).
     Duplicate keys: first row wins, later duplicates get DUPLICATE_KEY.
  4. Safety checks per tab (skip unless force=true):
       - tab has zero data rows while the DB has records → SAFETY_STOP_EMPTY
       - would mark > 25% of active users INACTIVE in one run → SAFETY_STOP_MASS_DEACTIVATION
  5. Apply in this order (each step in its own transaction; later steps only see valid earlier data):
       a. Departments (without heads)
       b. Users (create / update / deactivate / reactivate)  → then department heads
       c. KPIs
       d. Courses, CourseContent, QuizQuestions
       e. KpiCourseLinks, KpiExclusions
       f. Actuals → compute scores
  6. For every new or changed score (in a per-score transaction):
       snapshot target/threshold/direction/departmentId, compute achievementPct + status,
       run auto-assignment (BUSINESS_RULES §5), update impact records (§9), write audit rows.
  7. After commits: send queued emails (assignment emails and one KPI_SCORE_RECORDED summary per employee; **welcome emails are not sent here**, they wait until an admin sends them).
  8. Finish SyncRun with status SUCCESS / PARTIAL / FAILED and a JSON summary:
       { tab: {created, updated, unchanged, deactivated, errors}, missingFromSheet: [...] }
```

### Rules per entity

- **Upsert by natural key** (users by email; departments by name; KPIs by department+name; courses by `courseCode`; content by courseCode+position; questions by courseCode+questionNo; scores by employee+KPI+cycle). A re-run with identical data changes nothing (idempotent).
- **Sheet always wins** for fields the sync still writes. Departments, users, KPIs, course links, exclusions, courses, content, questions, and confirmed results can be edited in the app, and the next sync can overwrite those edits.
- **Nothing is hard-deleted by sync.** A key that disappears from the sheet is reported as `MISSING_FROM_SHEET` in the sync summary and left untouched. Removal happens through `status`:
  - Users `INACTIVE` → deactivate flow from `BUSINESS_RULES.md` §8 (assignments cancelled, history kept, login blocked).
  - KPIs `ARCHIVED`, courses `ARCHIVED`.
  - Questions: if a question row disappears, it is marked `active = false` (history preserved).
  - Course content items: if a row disappears, the item is marked `active = false`; viewed marks are kept and progress is recalculated on active items only.
- **Referential integrity is validated against the final state of the sheet:**
  - A department head cannot be set INACTIVE unless the Departments tab names a different ACTIVE head → row error `DEPARTMENT_NEEDS_HEAD`.
  - A manager set INACTIVE while ACTIVE users still list them as `managerEmail` → row error `MANAGER_HAS_REPORTS`.
  - Employee with unknown department/manager → `UNKNOWN_DEPARTMENT` / `UNKNOWN_MANAGER`.
  - Actuals for unknown employee, KPI not found in the employee's department (or in the row's `department`), archived KPI, cycle not ended, or cycle format not matching frequency → row error; row skipped.
  - Course set `PUBLISHED` without content, without an assessment, or with an invalid quiz (see rule below) stays `DRAFT` and reports `COURSE_NOT_PUBLISHABLE`.
  - Quiz rules: ≥ 1 question, each with ≥ 2 options and a valid `correctOption`.
- **New user →** create ACTIVE with no password. The welcome (set-password) email is **held until an admin sends it** from the Users page (`welcomeEmailsMode = HOLD`, default; throttled sending).
- **Changed score value →** recompute achievement and status using the **snapshot already stored** for that score (target and threshold at the time it was first recorded), update the row, write `SCORE_CHANGED_BY_SYNC` audit with before/after, re-run auto-assignment (which will not duplicate), recompute impact. If the KPI's target changed after the score was recorded, the old score keeps the old target.
- **At least one ACTIVE ADMIN must remain:** a sync whose final state has no ACTIVE admin is stopped with `SAFETY_STOP_NO_ADMIN` and nothing is changed (EC-S18). Role changes (`ROLE_CHANGED`) are audited and alert existing admins.
- **Cycle must have ended**: results are processed only after the cycle's end (`cycleEnd <= now`); earlier rows wait (`CYCLE_NOT_ENDED`, info).
- **Final flag:** only `final = TRUE` rows count (`NOT_FINAL`, info). If a row that was final is later set back to FALSE, the existing score stays unchanged and the Sync page shows `FINAL_WITHDRAWN` (warning); to correct a result, edit its value while `final` stays TRUE.
- **Sheet edits by managers:** you may give managers edit access to the sheet; the app does not check who edited. Control this with Google Sheets permissions (for example, protected ranges per department tab).

## 5. Error visibility (read-only sheet, so errors live in the app)

- **Admin → Sync page:** last run time, status, duration, per-tab counts, and a table of issues (tab, row number, key, code, message) with a CSV download so the person fixing the sheet can find the row quickly.
- **Banner** on the admin dashboard when the last run was PARTIAL/FAILED or older than 3 intervals.
- **Email** to admins when a run FAILS or when issues are new compared with the previous run (once per distinct issue set).
- Issue codes: `TAB_HEADER_MISSING`, `REQUIRED_VALUE_MISSING`, `INVALID_VALUE`, `DUPLICATE_KEY`, `UNKNOWN_DEPARTMENT`, `UNKNOWN_MANAGER`, `UNKNOWN_EMPLOYEE`, `UNKNOWN_KPI`, `UNKNOWN_COURSE`, `KPI_LOCKED_FIELD`, `CYCLE_NOT_ENDED` (info), `NOT_FINAL` (info), `FINAL_WITHDRAWN` (warning), `CYCLE_FORMAT_MISMATCH`, `MANAGER_HAS_REPORTS`, `DEPARTMENT_NEEDS_HEAD`, `COURSE_NOT_PUBLISHABLE`, `SAFETY_STOP_EMPTY`, `SAFETY_STOP_MASS_DEACTIVATION`, `SAFETY_STOP_NO_ADMIN`, `EMPLOYEE_CODE_MISMATCH`, `USER_EMAIL_CHANGED` (info), `MISSING_FROM_SHEET` (warning), `STALE_CYCLE` (info).

## 6. KPI definition changes via the sheet

- Changing `target`, `thresholdPct`, `consecutiveCycles`, `deadlineDays`, `mandatory`: applies to **scores synced after the change**; existing scores keep their snapshots.
- Changing `direction` or `frequency` of a KPI that already has scores is rejected (`KPI_LOCKED_FIELD`); create a new KPI row (new `kpiName`) and archive the old one.

## 7. Data the sync touches (and does not)

| Still written by sync | App-owned (never overwritten by sync) |
|---|---|
| Departments, department heads (also editable in the app) | Passwords, notification preferences |
| Users (name, role, department, manager, status, ...) (also editable in the app) | Assignments, deadlines edited by managers, removal reasons |
| KPIs, KPI→course links, exclusions (also editable in the app) | Content progress, attempts, grades, feedback |
| Courses, content, quiz questions | Impact records, notifications, audit log |
| Actuals (raw KPI results) → derived scores | Calculated scores' derived fields (recomputed by the app) |

## 8. Operational notes

- **Volume:** ~105 users × ~5 KPIs × 12 cycles ≈ 6–7k Actuals rows a year. A full read-and-compare each run is fast; no incremental sync is needed.
- **API quotas:** one `batchGet` per run is far below Google's limits.
- **Time to appear:** data changes appear in the app within one sync interval (default 10 minutes), or immediately after **Sync now**. The UI shows "Data last synced at ...".
- **Disaster recovery:** the sheet is the master for its entities, so the database can be rebuilt from the sheet plus backups of app-owned data. Keep Google Sheet version history on.
- **Testing:** use the fake `SheetReader` with fixtures per scenario (valid data, each issue code, idempotent re-run, mass-deactivation guard, changed score, disappearing row).

## 9. Who may edit the sheet (permissions)

Until cutover, the sheet can still overwrite in-app edits. Sheet permissions still matter for the tabs the sync writes. Set them in Google Sheets (protected sheets/ranges) and keep the list in the sheet runbook:

| Tab | Who may edit | Why |
|---|---|---|
| `Users`, `Departments` | **HR only** | Controls roles (including ADMIN), managers, who is active |
| `Actuals` | **HR only** (or people HR delegates by name) | Controls KPI results, which trigger training |
| `KPIs`, `KpiExclusions` | HR; managers only for their own department's rows (protected ranges) | Targets and thresholds drive scoring |
| `Courses`, `CourseContent`, `QuizQuestions`, `KpiCourseLinks` | HR only | Course catalogue and which training a KPI triggers |

Everyone else: Viewer or no access. Keep Google's version history on. The app adds a second line of defence: all role changes are audited and alert every admin, and a sync that would leave no ACTIVE admin is stopped.
