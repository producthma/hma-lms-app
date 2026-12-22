# Sheet runbook

This is for the person who maintains the Google Sheet. The app only reads the sheet.

## Share the sheet

1. Create a Google Cloud service account with the Sheets API enabled.
2. Give it the readonly scope `https://www.googleapis.com/auth/spreadsheets.readonly`.
3. Share the sheet with the service account email as **Viewer**.
4. Put the sheet id, service account email, and private key in the app secrets. Never commit the key.

Keep Google version history on. Use a separate test sheet for staging.

## Who may edit

| Tab | Who may edit |
|---|---|
| `Users`, `Departments`, `Actuals` | HR only |
| `KPIs`, `KpiExclusions` | HR; managers only for their own department rows |
| `Courses`, `CourseContent`, `QuizQuestions`, `KpiCourseLinks` | HR only |

Everyone else is a Viewer or has no access. Protect those ranges in Google Sheets.

## Tabs and columns

Row 1 is headers. Names are case-insensitive. Extra columns are ignored. Do not rename tabs or headers. Rows whose first key starts with `#` are comments.

- `Departments`: `name`, `managerEmail`
- `Users`: `email`, `name`, `role`, `department`, `managerEmail`, `jobTitle`, `employeeCode`, `status`
- `KPIs`: `department`, `kpiName`, `unit`, `direction`, `target`, `thresholdPct`, `frequency`, `status`, plus optional `description`, `consecutiveCycles`, `deadlineDays`, `mandatory`, `weight`
- `Courses`: `courseCode`, `title`, `category`, `status`, `assessmentType`, and optional description, tags, duration, instructions, max attempts, time limit
- `CourseContent`: `courseCode`, `position`, `type`, `title`, `url`
- `QuizQuestions`: `courseCode`, `questionNo`, `question`, `optionA`, `optionB`, `correctOption`
- `KpiCourseLinks`: `department`, `kpiName`, `courseCode`
- `KpiExclusions`: `employeeEmail`, `department`, `kpiName`, `reason`
- `Actuals`: `employeeEmail`, `kpiName`, `cycleKey`, `value`, `final`, optional `department` and `note`

## Plain-text cycleKey

Format the `Actuals.cycleKey` column as **Plain text**. Otherwise Sheets turns `2026-12` into a date. Monthly keys look like `2026-12`. Quarterly keys look like `2026-Q4`.

Set `final` to `TRUE` only after the figure is checked. Blank or `FALSE` rows are ignored.

## Dropdowns

Use data validation dropdowns for `role` (`EMPLOYEE`, `MANAGER`, `ADMIN`), `status` (`ACTIVE`, `INACTIVE` on Users; `ACTIVE`, `ARCHIVED` on KPIs; `DRAFT`, `PUBLISHED`, `ARCHIVED` on Courses), `direction`, `frequency`, content `type`, and `assessmentType`.

## Remove someone

Do not delete the row. Set `status` to `INACTIVE`. The next sync blocks login, cancels open assignments, and keeps history. To bring them back, set `ACTIVE` again.

The same idea applies elsewhere: archive a KPI or course instead of deleting the row.

## Read Sync page issues

Open Admin → Sync. Each issue shows the tab, row number, key, code, and message. Download the CSV if you want to work through the list in the sheet.

Common codes:

- `TAB_HEADER_MISSING`: a required header is missing, so that tab was skipped.
- `INVALID_VALUE` or `REQUIRED_VALUE_MISSING`: fix that row.
- `UNKNOWN_DEPARTMENT`, `UNKNOWN_MANAGER`, `UNKNOWN_EMPLOYEE`, `UNKNOWN_KPI`, `UNKNOWN_COURSE`: the name or email does not match.
- `CYCLE_NOT_ENDED` or `NOT_FINAL`: the result is waiting. This is expected.
- `MANAGER_HAS_REPORTS` or `DEPARTMENT_NEEDS_HEAD`: name a new manager or head before setting the old one inactive.
- `SAFETY_STOP_MASS_DEACTIVATION` or `SAFETY_STOP_EMPTY`: the sync stopped to protect data. Check the sheet before an admin forces the run.
- `MISSING_FROM_SHEET`: a row disappeared. Nothing was deleted. Put the row back or set status if the person or item should be removed.

After a fix, wait for the next sync or ask an admin to press **Sync now**.
