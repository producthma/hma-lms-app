# Changelog

## 1.0.0

### Added
- Sheet sync for departments, users, KPIs, courses, and results.
- Assignments, quizzes, submissions, auto-assignment, and impact.
- Dashboards, reports, audit log, and settings.
- What's new prompt, version footer, health check, and maintenance banner.

### Added
- Personal KPI assignments and personal targets, with a month or quarter view on My KPIs, the manager team member page, and the admin user page.

### Changed
- KPI edit pages label the definition target as the default for new assignments, and list personal targets so admins and managers can change them there.
- Managers can link and unlink published courses on their own department KPIs. After a score is confirmed, a saved reason closes its box and appears on the employee's KPI history.
- Reasons saved before they moved to the score note still count. They were stored on the correction audit. An optional `npm run backfill-reasons` dry run can copy them onto empty score notes.
- Saving a score reason succeeds when the database pool has one connection. The save reads the earlier correction reason on the same transaction that writes the note.
- Managers have a Courses tab on `/manager/courses` with the same catalogue and editor as admins.
- Admins can assign a course to all employees, all managers, or individuals. Managers assign within their department.
- The app is the master for departments, users, KPIs, courses, and results.
- Leftover sheet sync code, settings, Google Sheet environment variables, and sync history screens are removed. Historical sync rows stay.

### Release note
KPI results now drive training. Sign in, open My Training, and complete assigned courses. Admins and managers maintain people, KPIs, courses, and results in the app.
