# Problem Statement

**Project:** KPI-Linked Training & Performance Tool (internal HR tool)
**Status:** Approved direction, ready to build | **Last updated:** 15 Dec 2026 | **Owner:** Rutvi (Product Owner)

## 1. Context

The organisation has about **105 employees across 7 or more departments**. Each department has its own KPIs. Managers (the department heads) review performance, and HR runs training. Today, performance tracking and training live in separate places, and the organisation uses Google Sheets to hold its working data.

## 2. The problem

Performance and learning are not connected.

- **Managers see a weak KPI result but have no quick, consistent way to turn it into the right training.** Whether training happens depends on who notices, remembers and follows up.
- **Employees don't know what to learn to improve.** Training is generic or ad hoc, not tied to their own results.
- **Nobody can tell whether training works.** There is no record of KPI results before and after a course, so HR can't show the value of training or decide what to keep.
- **Training progress is invisible.** There is no single place for an employee, manager or HR to see who has been assigned what, who has finished, who is overdue and what they scored.
- **Data is scattered.** KPI results, course lists and employee lists exist in sheets and other places, and nothing ties them together.

## 3. Who is affected

| Who | Pain today | What they need |
|---|---|---|
| **Employees** | Unclear what to learn; no view of their KPIs and training in one place | Their own KPI results, assigned training with deadlines, progress and scores, plus an open course library |
| **Managers (department heads)** | Manual follow-up; no team-wide view of performance vs training | Team heatmap, automatic assignment when results fall short, ability to adjust, a to-do list of overdue/failed/ungraded items |
| **HR / Admin** | No organisation-wide picture; can't prove training impact | Completion and performance dashboards, impact reports, a reliable sheet-to-app data flow |

## 4. Desired outcome

A single tool where **KPI results drive learning automatically**:

1. KPI results are loaded from the organisation's Google Sheet.
2. The tool calculates how each employee is doing against target.
3. When a result falls below its threshold, the tool **automatically assigns the linked training** to that employee.
4. Employees complete the course in the tool and **pass an assessment** to count as done.
5. The tool then **compares KPI results before and after** the training to show whether it helped.
6. Employees, managers and HR each get a dashboard for their level.

## 5. Goals

- Link every KPI to relevant training so performance gaps become learning actions without manual chasing.
- Give each employee one place for KPIs, assigned training and progress.
- Give managers control over their team's training (edit, remove, add, grade) without extra admin work.
- Give HR an organisation-wide view of KPI health, training completion and training impact.
- Provide an open training library anyone can use for self-driven learning.
- Keep Google Sheets as the place where the organisation's data is maintained, with no double entry.

## 6. Non-goals (version 1)

- Integrations with HRMS, payroll, SSO, Slack or Teams.
- Live or instructor-led session scheduling.
- Full appraisal workflows (ratings, 360 feedback, compensation).
- Hosting course videos or files (course content is links to existing material).
- Native mobile apps (responsive web only).
- Certificates, badges and learning paths (planned for later).
- Entering or editing KPI scores inside the tool (results come from the sheet).

## 7. Scope in one view

**In scope:** Google Sheets one-way sync (users, departments, KPIs, courses, quiz questions, KPI-to-course links, KPI results); automatic score calculation; automatic training assignment with manager overrides; training library with self-enrolment; in-app assessments (auto-graded quizzes and manager-graded submissions); impact tracking; notifications and reminders; employee, manager and admin dashboards; reports and audit log; roles and permissions.

**Key product principles**
1. **The sheet is the master for organisation data and KPI results; the tool never writes to it.**
2. **Nobody enters scores in the tool.** People supply the raw result in the sheet; the tool calculates achievement and status.
3. **Training completion is earned, not self-declared:** passing an assessment completes a course.
4. **Managers stay in control:** automation proposes, managers can override.
5. **History is never lost:** removing someone or archiving something keeps the record.

## 8. Success measures

| Measure | Target |
|---|---|
| KPI-triggered trainings completed on time | 80% or more within 3 months of launch |
| Average assessment pass rate and attempts to pass | Tracked; improve over time |
| Average KPI improvement 1 and 2 cycles after linked training | Positive, reported per course |
| Employees logging in at least once a month | Tracked |
| Time from a KPI gap to training being assigned | From days to zero (automatic) |
| Sync health | Latest sync successful and not older than 3 intervals |

## 9. Assumptions

1. One organisation, about 105 employees, flat hierarchy: department heads are the managers.
2. Each employee has one department and one manager.
3. KPI results are produced monthly by default and added to the sheet by HR (or people HR delegates); a result counts only once marked final and its cycle has ended.
4. Only results below a KPI's threshold ("Critical") trigger training; all mapped courses are assigned with no cap, and managers are warned if someone has more than 5 active trainings.
5. One organisation-wide assessment pass mark (70% by default) and 3 attempts per course.
6. Course content already exists as links (YouTube, Drive, PDFs); the tool does not host media.
7. Timezone is Asia/Kolkata (configurable).

## 10. Constraints

- No fixed launch date; no technology, brand or hosting constraints were given.
- No external system integrations at launch.
- The sheet must stay the master, so the sync is one-way and read-only.
- Must support live use: changes after launch must not disrupt people who are mid-course (see `RELEASE_MANAGEMENT.md`).

## 11. Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| Wrong or half-entered values in the sheet trigger unwanted training | Automation acts on whatever the sheet says | Row validation, audit trail, manager can remove assignments, `final` flag on results, only ended cycles, staleness guard (see `edge-cases.md`) |
| Sheet structure changes break the sync | Sync depends on tab and column names | Clear errors on the admin Sync page, staging sheet, documented change process |
| Honour-system "Mark as viewed" for link-based content | Can't verify actual watching | Assessment is the real completion gate |
| Too many assigned trainings overload people | No cap on auto-assignment | Overload warning for managers, deadline edits |
| Anyone with sheet edit access can change data or roles | The sheet is the master | Tab-level permissions, audit and alerts for role changes |
| Low adoption | Tool only helps if people use it | Pilot department first, "What's new" prompts, simple dashboards |

## 12. Related documents

`README.md` (index) · `Engineering.md` · `edge-cases.md` · `BUSINESS_RULES.md` · `SHEET_SYNC.md` · `DATABASE_SCHEMA.md` · `API_SPEC.md` · `UI_SPEC.md` · `ARCHITECTURE.md` · `BUILD_PLAN.md` · `TESTING.md` · `RELEASE_MANAGEMENT.md` · `DECISIONS.md`

## 13. Open questions

See the "Decisions needed" table at the end of `edge-cases.md` (Q1 to Q12).
