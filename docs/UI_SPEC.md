# UI Specification

**Data note:** admins can create and edit departments and users in the app. Managers and admins can create and edit courses, and KPI definitions and exclusions. Managers and admins can link and unlink published KPI courses. Managers can enter and correct raw KPI results for their own team, and admins can do this for every department. Employees only view. Sheet sync no longer applies, so those edits are not overwritten. Nobody enters a score percent.

Design goals: clean, dense-but-readable HR dashboard; works on desktop first and is usable on mobile browsers. Use shadcn/ui components, Tailwind, lucide icons, Recharts. Light theme required; dark mode optional.

## 1. Global

- **Layout:** left sidebar (collapsible on mobile into a drawer), top bar with page title, notification bell (unread badge), user menu (profile, change password, sign out).
- **Navigation by role:**
  - Each role sees only its own menu. Admins do NOT get personal pages; if someone is also a manager or employee, they use a separate account for that.
  - Employee: Dashboard, My KPIs, My Training, Library, Notifications.
  - Manager: everything an employee sees, plus Team Dashboard, Team, KPIs, Results, Courses, Assignments, Reviews.
  - Admin (starts on Org Dashboard): Org Dashboard, Users, Departments, KPIs, Results, Courses, Assignments (org-wide), Reviews (only submissions no manager can grade), Reports, Settings, Audit Log, Notifications (admin alerts such as role changes). No My KPIs, My Training, Library, Team Dashboard or Team.
- **Landing page after login:** Employee -> /dashboard, Manager -> /manager, Admin -> /admin (Org Dashboard). An admin who opens an employee-only page is redirected to /admin.
- **Status colours (consistent everywhere):** ON_TRACK green, AT_RISK amber, CRITICAL red; assignment statuses: Assigned (blue), In progress (indigo), Pending review (purple), Completed (green), Failed (red), Overdue (red outline badge), Removed/Cancelled (grey). Always pair colour with text/icon (accessibility).
- **Every list page** has: search, filters, sort, pagination, empty state, loading skeleton, error state with retry.
- **Confirmation dialogs** for destructive actions (remove assignment asks for reason; reset-attempts and swap-course show what will change).
- **"What's new":** after a release, a small dialog/banner on the dashboard shows the latest release notes once per user until dismissed (`lastSeenVersion`); a footer link opens the full history at `/whats-new`. The footer also shows the app version.
- **Update available:** the client polls `GET /api/health` (version) every few minutes; if the server version differs from the loaded one, show a non-blocking banner "A new version is available, refresh when you're ready".
- **Maintenance banner:** admins can set a message in Settings (e.g. "Maintenance tonight 10 pm to 10:15 pm") shown on every page.
- **Toasts** for success/failure. Forms show inline Zod errors.
- **Dates** shown in the configured timezone; deadlines show relative text ("in 3 days", "2 days overdue") plus absolute date on hover.

## 2. Route map

| Route | Role | Purpose |
|---|---|---|
| `/login`, `/forgot-password`, `/reset-password?token=` | public | Auth |
| `/dashboard` | E M | Employee dashboard (5.1) |
| `/kpis` | E M | My KPIs: list, per-KPI detail with trend |
| `/training` | E M | My training (assigned + self-enrolled), tabs by status |
| `/training/[assignmentId]` | E M | Course player: content list, progress, assessment launch |
| `/assessments/[attemptId]` | E M | Take quiz / submit assignment / view result |
| `/library`, `/library/[courseId]` | E M | Browse, filter, enroll |
| `/notifications` | all | Full list |
| `/manager` | M | Team dashboard (5.2) |
| `/manager/team`, `/manager/team/[userId]` | M | Team list; employee drill-down (their dashboard view + actions) |
| `/manager/kpis`, `/manager/kpis/[id]` | M | KPI definitions, personal assignments, and latest team results |
| `/manager/results` | M | Cycle grid for entering and correcting raw results for the manager's own team |
| `/manager/courses`, `/manager/courses/[id]` | M | Same catalogue and editor as `/admin/courses`, on manager routes |
| `/manager/assignments` | M | Department assignment management (FR-19) |
| `/manager/reviews` | M | Submissions to grade |
| `/admin` | A | Org dashboard, the admin's home page (5.3) |
| `/admin/users`, `/admin/users/[id]` | A | User list/detail, create and edit, deactivate and reactivate, resend welcome email |
| `/admin/departments` | A | Create, rename, set head, archive and restore departments |
| `/admin/kpis`, `/admin/kpis/[id]` | A | KPI definitions across all departments, personal assignments, and latest results |
| `/admin/results` | A | Cycle grid for entering and correcting raw results for any department |
| `/admin/courses`, `/admin/courses/[id]` | A | Course catalogue and editor: draft, details, content links, quiz questions, publish, archive |
| `/admin/assignments` | A | Org-wide assignment monitoring with the same row actions as managers, for support cases |
| `/admin/reviews` | A | Only submissions that no manager can grade (the submitter is a manager with no manager, or the employee has no active manager) |
| `/admin/reports` | A | Report picker + filters + export |
| `/admin/settings` | A | Pass mark, overload threshold, default deadline days, reminder days, timezone, welcome email settings, maintenance banner, feature flags, send test email |
| `/admin/audit-log` | A | Filterable log |

## 3. Employee screens

### 3.1 Dashboard (`/dashboard`) — PRD 5.1
Widgets (top to bottom):
1. **KPI summary cards:** one per KPI: name, latest value vs target, achievement %, status badge, small sparkline of past cycles. Click → KPI detail.
2. **Needs attention strip:** overdue items and deadlines within 7 days (title, course, due date, "Continue" button).
3. **My training:** progress list (progress bar, status badge, deadline, source tag: "Assigned for KPI: X" / "Assigned by manager" / "Self-enrolled", best assessment score).
4. **Impact:** for completed KPI-linked training, "KPI went from 62% → 81% (+19 pts)" with a small bar pair; show "waiting for next score" when empty.
5. **Training history:** completed courses, date, score.
6. **Recommended from library:** up to 5 course cards.
Empty states: no KPIs yet ("Your manager has not recorded scores"), no training.

### 3.2 My KPIs (`/kpis`)
KPI detail (`/kpis/[id]`): line chart of achievement % over cycles with target line (100%) and threshold line; table of cycle, value, personal target, achievement, Met or Not met, status, and the saved reason. The reason is the score note, or an earlier correction reason when the note is empty. A long reason has Read more. Months with no reason show nothing. Draft reasons are not shown.

### 3.3 Course player (`/training/[assignmentId]`)
- Header: course title, deadline badge, status, progress bar.
- Content list: each item is a **link** with a type icon. Embeddable items (YouTube, Google Drive preview) open in an embedded player; others open in a new tab. The employee clicks **Mark as viewed** for each item (progress cannot be tracked inside embeds).
- **Assessment card:** locked state ("Complete all content to unlock"), attempts left, pass mark, time limit, "Start assessment".
- If FAILED: explanation and "Ask your manager to reset attempts".

### 3.4 Assessment (`/assessments/[attemptId]`)
- Quiz: one question per page or scrollable list, progress indicator, timer if limited, answers are autosaved to the server after each answer, so refresh or lost connection loses nothing, confirm on submit. Result: score, pass/fail, which questions were wrong, attempts left.
- Submission: instructions, text area, file upload, submit; afterwards "Pending review" state and feedback when graded.

### 3.5 Library
- Search bar + filters (category, skill tag, format, duration, KPI) + card grid (title, tags, format icon, duration, status chip). Course page: description, contents list (titles only), assessment info, supported KPIs, "Enroll" / "Continue" / "Completed on ...".

## 4. Manager screens

### 4.1 Team dashboard (`/manager`) — PRD 5.2
1. **Team KPI heatmap:** default rows = KPIs, columns = employees. A Rows: KPIs / People toggle flips the grid and remembers the choice. The first column and header row stay sticky. Each cell shows a compact StatusBadge and achievement %. An empty cell is a dash with the tooltip "No score yet". Click a person → employee drill-down. Cycle selector (default latest).
2. **Team training status:** stat tiles (Assigned, In progress, Pending review, Completed, Overdue, Failed) + stacked bar by employee.
3. **Action list** (the most important widget): grouped lists with counts: Overdue trainings, Submissions to review, Failed (needs reset/reassign), Employees with Critical KPI and no training, **Overload warnings** (employee has > N active trainings).
4. **Team impact:** before/after table (employee, KPI, course, baseline → after1 → after2, delta), viewable per KPI and per course; when several courses were completed for the same KPI in the same cycle window, a note explains they share the movement and shows the overlap count.
5. Quick links: KPI definitions, assignments, reviews.

### 4.2 Assignments (`/manager/assignments`) — FR-19
Table: employee, course, source, triggering KPI, deadline, status, progress. The list is every assignment for active people in the manager's department, including the manager. Row actions: Edit deadline, Toggle mandatory, Swap course, Remove (reason dialog), Reset attempts (when failed). Toolbar: "Assign training" dialog (everyone in the department, or search and pick individuals, plus course, due date, and mandatory). The dialog shows how many people the assignment will reach, then assigned and skipped counts. A request for anyone outside the department is rejected. Filters by employee, status, source, KPI, overdue. When the employee has completed the same course before, the row shows "Previously completed on <date>".

### 4.2a Courses (`/manager/courses`)
Managers use the same catalogue, filters, draft form, and course editor as admins. Links stay on `/manager/courses` and `/manager/kpis`. Admins stay on `/admin/courses`.

### 4.3 KPIs (`/manager/kpis`)
Managers can create and edit KPIs for their own department. List of department KPIs (status, target, threshold, frequency, linked courses count). Detail page: definition editor, training rule, linked courses with the same add and remove controls as the admin page, a note of how many assigned people a link change affects, personal assignments, team results. The Target field is labelled "Default target (used for new assignments)" with helper text that changing it does not change anyone's personal target. The personal assignments table lists everyone assigned this KPI: person, personal target, and a small edit control. A manager can edit only their own team; other people are read-only. Above the table, "Set everyone's target to ..." plus Apply asks for confirmation with how many people it will change, then updates only the manager's team. Archive keeps the KPI.

### 4.4 Team results (inside the dashboard and employee drill-down)
Managers see calculated results on the heatmap, per-employee KPI history, and a "No result yet for this cycle" state. Result entry is on `/manager/results`.

### 4.4a Results (`/manager/results`)
Managers enter a raw value for their own team, for one ended cycle. The grid covers the team at once, with KPIs as rows by default and a Rows: KPIs / People toggle. Each cell is a compact input with the unit as a suffix. Save drafts and Confirm results stay in a sticky bar. Save drafts does not score or assign. Confirm calculates achievement and status. After confirm, each score without a saved reason has a reason box and the text "Visible to the employee." A saved box disappears. A score counts as saved when it has a score note or an earlier correction reason. The page shows "x of y reasons added", then "All reasons added" when every box is filled. A correction keeps the score snapshot and still asks for a correction reason when the confirmed value changes.

### 4.5 Reviews (`/manager/reviews`)
Queue of submissions: employee, course, submitted at. Detail: text, file download, score input (0 to 100), feedback, Submit grade (shows pass/fail preview vs pass mark).

### 4.6 Employee drill-down
Reuses the employee dashboard components in read-only mode with a header (name, department) and manager actions (assign training, view history).

## 5. Admin screens

### 5.1 Org dashboard (`/admin`) — PRD 5.3
1. Summary tiles: total active users, active learners, completion rate, on-time rate, average assessment score.
2. **KPI health by department:** stacked bars (ON_TRACK/AT_RISK/CRITICAL share).
3. **Training completion** by department/manager/course over time (line/bar, filterable).
4. **Overdue and failed** tables with filters and CSV export.
5. **Course performance:** table (enrollments, completion rate, avg score, pass rate, avg KPI improvement, n).
6. **Library usage:** top viewed courses, self-enrolled vs assigned split.
7. Global filters: department, manager, date range; Export buttons (CSV/Excel).

### 5.2 Users (`/admin/users`)
Table (name, email, role, department, manager, status) with filters. Admins can add a user and edit role, department, manager, job title, employee code, email, and name. New users have no password until welcome is sent. Admin accounts have no department. Deactivate blocks login, cancels open assignments, and keeps history. Reactivate does not restore assignments. Detail page shows the same edit form and the assignments summary. Actions: **Send welcome emails** (a banner shows how many users are pending; sends to all pending in a throttled batch, or to the selected users; shows progress and failures) and **Resend welcome email** for a single user.

### 5.2a Departments (`/admin/departments`)
Admins can create a department, rename it, set an active manager in that department as head, and archive it instead of deleting it. Existing ids stay the same. Archive is refused while active people still belong to the department.

### 5.2b KPIs (`/admin/kpis`)
Admins can create and edit KPIs for every department, archive a KPI, and link or unlink published courses. The page notes how many assigned people a link change affects. The Target field is labelled "Default target (used for new assignments)" with helper text that changing it does not change anyone's personal target. The personal assignments table lists everyone assigned this KPI: person, personal target, and a small edit control for anyone. Above the table, "Set everyone's target to ..." plus Apply asks for confirmation with how many people it will change, then updates everyone assigned. Target, threshold, and rule changes apply only to later scores. Direction and frequency stay locked once scores exist. Result entry is on `/admin/results`.

### 5.2c Results (`/admin/results`)
Admins choose a department and an ended cycle, then enter raw values for that department. Drafts do not score until confirmed. Nobody enters a percent. After confirm, reason boxes work the same way as on `/manager/results`.

### 5.3 Courses (`/admin/courses`)
Admins can create a draft, edit title, description, category, tags, and duration, add and edit content links and quiz questions, publish, and archive. Managers have the same screens on `/manager/courses`. Publish is refused until the course has content and a valid assessment. Archive keeps existing assignments. Content stays as links. Catalogue table keeps status and department filters, linked KPIs, content count, assessment type, and a problems flag. Detail shows mapped KPIs. On the admin detail page, Delete sits next to Archive and uses the danger button style. Managers do not see Delete. If the course cannot be deleted, Delete is disabled and the reason is shown. Delete asks the admin to type the course code and lists the content items, questions, KPI links, untouched assignments, and how many people they belong to.

### 5.3a Assignments (`/admin/assignments`)
Admins assign a published course to all active employees, all active managers, or searched individuals. The dialog keeps due date and mandatory, shows how many people a bulk assignment will reach, and then shows assigned and skipped counts.

### 5.4 Settings (`/admin/settings`)
Pass mark, overload threshold, default deadline days, reminder days, timezone, welcome email settings, maintenance banner, and feature flags. Each change audited. Sync interval and safety-stop settings are gone. A **Send test email** panel takes one recipient and sends a fixed message that names the environment, the sender address, and the time. The result appears on the page: success, or the provider error with no secrets.

### 5.5 Audit log
Filterable table with before/after JSON diff viewer.

## 6. Component inventory (build once, reuse)

`StatusBadge` (score + assignment), `KpiCard`, `Sparkline`, `TrendChart`, `Heatmap`, `ProgressBar`, `DeadlineBadge`, `SourceTag`, `StatTile`, `DataTable` (server-side pagination/sort/filter), `FilterBar`, `ConfirmDialog`, `ReasonDialog`, `EmptyState`, `CourseCard`, `ContentList`, `QuizRunner`, `FileUploader` (submission files only), `UserPicker` (assignments), `CoursePicker` (assignments), `CycleSelector`, `NotificationBell`, `PageHeader`.

## 7. Accessibility and quality bar

- Keyboard-operable everywhere, visible focus, labelled inputs, `aria-live` for toasts and save results.
- Colour is never the only status indicator.
- Heatmap and charts have a table fallback / accessible text summary.
- Forms prevent double-submit; mutations show pending state.
- Mobile: tables become stacked cards or scroll horizontally with sticky first column. Heatmap and result grids switch to one card per person.
