# Edge Cases

Unusual, risky and "what if" situations, with the expected behaviour. Use this when writing logic and tests: every row marked **Covered** or **Default** needs an automated test, and the test name should include the ID (e.g. `EC-S07`).

**Status legend**
- **Covered:** already specified in the other docs (reference given).
- **Default:** new behaviour proposed here as the default. All Default rules have been approved and are written into the other docs; the changes are listed in the "Changes made" sections below.
- **Open:** a decision is needed (listed in "Decisions needed" at the end). The behaviour shown is the safe default until decided.

## 1. Google Sheet and sync

Sheet sync is removed. The rows below are historical. Current behaviour is in `SHEET_SYNC.md` and `BUSINESS_RULES.md`.

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-S01 | A header cell is renamed or deleted | That tab is skipped with `TAB_HEADER_MISSING`; other tabs still sync; run is PARTIAL; admin alerted | Covered (SHEET_SYNC §4) |
| EC-S02 | A whole tab is renamed, deleted or empty | Tab skipped; empty tab with existing records triggers `SAFETY_STOP_EMPTY`; nothing is deleted | Covered |
| EC-S03 | Google Sheet unreachable, permission revoked, API quota or network error | Run marked FAILED, data unchanged, retried next interval; banner on admin pages; admins emailed | Covered (SHEET_SYNC §5) |
| EC-S04 | Two syncs start at the same time (cron + "Sync now") | Second is rejected (`SYNC_ALREADY_RUNNING`); a lock older than 15 min is treated as stale | Covered |
| EC-S05 | A sync is interrupted halfway (deploy, crash) | Each score is its own transaction; the next run finishes the job with no duplicates | Covered (BUSINESS_RULES §15) |
| EC-S06 | Someone is mid-edit in the sheet when the sync reads it (half-typed row) | Incomplete rows fail validation; **a result row counts only when `final = TRUE`**, so drafts and half-typed values are ignored (`NOT_FINAL`) | Covered (SHEET_SYNC §3, §4) |
| EC-S07 | A typo makes a value look critical (e.g. 7 instead of 70) and training is assigned | Prevented in most cases by the `final` flag (value is checked before it is marked TRUE). If a wrong final value slips through, correcting it updates the score on the next sync, but **assignments already created stay** (manager can remove them) | Covered |
| EC-S08 | Duplicate keys (same email, same KPI in a department, same course code, same result row) | First row wins; later duplicates get `DUPLICATE_KEY` | Covered |
| EC-S09 | Extra columns or notes added by users | Ignored | Covered |
| EC-S10 | Column order changed | No effect (columns found by header name) | Covered |
| EC-S11 | Cells with leading/trailing spaces or different letter case in emails/names/enums | Trimmed; emails lowercased; enums case-insensitive | Default |
| EC-S12 | `cycleKey` turned into a date by Google Sheets | Accepted for monthly KPIs (year + month); real dates and serial numbers parsed; text recommended | Covered (SHEET_SYNC §3) |
| EC-S13 | `value` is blank | Row skipped silently (no result yet); **0 is a valid result** | Default |
| EC-S14 | `value` is text, negative, an error cell (`#N/A`, `#REF!`) or a formula result that is empty | `INVALID_VALUE`; row skipped | Covered |
| EC-S15 | Numbers with commas/percent signs or locale decimals (`1,5` vs `1.5`) | Unformatted values are read from the API so numbers arrive as numbers; text numbers rejected as `INVALID_VALUE` | Default |
| EC-S16 | A row is deleted instead of status changed | Nothing is deleted in the app; `MISSING_FROM_SHEET` warning | Covered |
| EC-S17 | Sheet reorganised so >25% of users would become inactive | `SAFETY_STOP_MASS_DEACTIVATION` unless admin forces the run | Covered |
| EC-S18 | The sheet is edited to leave **no active admin** | Sync stops with `SAFETY_STOP_NO_ADMIN`; nothing changes | Default (approved) |
| EC-S19 | First-ever sync loads 105 users and months of history | Users are created **without any email**; welcome emails wait until an admin sends them (throttled); historical results do not flood assignments (see EC-A08) | Covered |
| EC-S20 | A later sync fixes a previously reported issue row | Row is applied normally; issue no longer reported | Covered |
| EC-S21 | The same sheet is shared across staging and production by mistake | Historical. Sheet access is removed. Staging still shows a STAGING banner | Covered (RELEASE_MANAGEMENT §1) |
| EC-S22 | Sheet is very large or slow | One `batchGet` per run; run time limit and logging; FAILED run on timeout, retried | Default |

## 2. Users and organisation

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-U01 | New user row | Created ACTIVE with no password; **no email until an admin presses "Send welcome emails"** (all pending or selected), then a set-password link valid 7 days is sent, throttled | Covered |
| EC-U02 | Welcome link expired, or an employee never received it | Admin uses "Resend welcome email" (immediate); user can also use "Forgot password" | Covered |
| EC-U03 | Employee's email address changes (same person, new email) | With an `employeeCode`, the user's email is **updated in place** (history stays, audited, admins notified). Without a code it appears as a new user plus a missing old one; HR sets the old row INACTIVE and history is not merged | Covered (BUSINESS_RULES §8) |
| EC-U04 | Duplicate `employeeCode` | Row rejected (`DUPLICATE_KEY`) | Covered |
| EC-U05 | Employee row has unknown department or manager | `UNKNOWN_DEPARTMENT` / `UNKNOWN_MANAGER`; row skipped | Covered |
| EC-U06 | Manager set INACTIVE while employees still report to them | `MANAGER_HAS_REPORTS`; no change until reports are reassigned | Covered (BUSINESS_RULES §8) |
| EC-U07 | Department head set INACTIVE with no replacement | `DEPARTMENT_NEEDS_HEAD` | Covered |
| EC-U08 | Employee transferred to another department | Old scores keep the old department. New department KPIs are assigned explicitly; a transfer does not create them | Covered |
| EC-U09 | Results arrive late for a KPI of the department the employee **used to** be in | The `Actuals` row can carry the optional `department` column; the score is stored under that department. Without it, the employee's current department is used | Covered (SHEET_SYNC §3) |
| EC-U10 | Employee reactivated | ACTIVE again; old assignments are **not** restored; KPIs resume | Covered |
| EC-U11 | Results exist for an INACTIVE employee | Stored for history; **never trigger assignments or notifications** | Default |
| EC-U12 | Manager with no manager above them | Their data is visible only to themselves and admins; their submissions are graded by admins | Default |
| EC-U13 | Admin has no department and no personal pages | Admin accounts are admin-only: they land on the Org Dashboard, see only admin screens and are redirected away from employee pages. The same person uses a separate manager/employee account if needed | Covered (UI_SPEC section 1) |
| EC-U14 | Employee whose manager is an ADMIN | Allowed (manager must be ACTIVE MANAGER or ADMIN) | Covered |
| EC-U15 | A department has no employees or only the head | Dashboards show empty states; no division by zero | Default |
| EC-U16 | Two people with the same name | Identified by email; names are display-only | Default |
| EC-U17 | Employee on leave during a deadline | No leave feature in v1; the manager extends the deadline (leave handling is in the v1.1 backlog) | Default (approved) |

## 3. KPIs, results and scoring

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-K01 | Target is 0, negative or blank | KPI row rejected (`INVALID_VALUE`) | Covered |
| EC-K02 | Threshold ≥ 100 or < 1 | KPI row rejected | Covered |
| EC-K03 | Lower-is-better KPI with value 0 | Achievement 200% (capped), On track | Covered (BUSINESS_RULES §2) |
| EC-K04 | Value far above target (e.g. 500%) | Achievement capped at 200% | Covered |
| EC-K05 | Achievement exactly 100 / exactly at threshold / just below | 100 On track; threshold = At risk; below threshold = Critical | Covered |
| EC-K06 | Monthly result row for a quarterly KPI (or vice versa) | `CYCLE_FORMAT_MISMATCH`; skipped | Covered |
| EC-K07 | Result for a cycle that has not ended | Ignored until the cycle ends (`CYCLE_NOT_ENDED`, info) | Covered |
| EC-K08 | Result for the **current, unfinished** cycle (partial month) | Same as above: not processed until the cycle has ended, so partial figures never trigger training | Covered |
| EC-K19 | `final` is TRUE and later set back to FALSE | Existing score stays unchanged; Sync page shows `FINAL_WITHDRAWN` (warning). To correct a result, edit the value while `final` stays TRUE | Covered |
| EC-K20 | `final` column missing from the `Actuals` tab | Tab skipped with `TAB_HEADER_MISSING`; admin alerted (no results are processed) | Covered |
| EC-K21 | Results not marked final by the time the next cycle starts | Counted on the Sync page as "not final" so HR can chase them; nothing is assigned from them | Covered |
| EC-K09 | Target/threshold changed in the sheet after results exist | Old scores keep their snapshot; new results use the new target | Covered |
| EC-K10 | `direction` or `frequency` changed on a KPI that has results | `KPI_LOCKED_FIELD`; create a new KPI and archive the old one | Covered |
| EC-K11 | KPI renamed in the sheet | Treated as a new KPI; the old one is flagged missing; old results stay with the old KPI. Recommended: archive the old row | Default |
| EC-K12 | KPI archived | No new triggers; history kept; hidden from current views | Covered |
| EC-K13 | Employee excluded from a KPI | No results used for triggering; not shown for that employee | Covered |
| EC-K14 | Result row refers to a KPI not in the employee's department | `UNKNOWN_KPI`; skipped | Covered |
| EC-K15 | A cycle has results for some employees but not others | Missing = "No result yet" in views; never treated as 0 or Critical | Default |
| EC-K16 | The same result is changed back and forth in the sheet | Each real change updates the score and is audited; unchanged re-reads do nothing | Covered |
| EC-K17 | New KPI added mid-year with no history | Works from its first result; "consecutive cycles" counts only available cycles | Default |
| EC-K18 | Rounding | Achievement rounded to 2 decimals; comparisons use the rounded value stored | Default |

## 4. Auto-assignment

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-A01 | Missed personal target, several mapped courses | One PUBLISHED mapped course, ordered by courseCode then title | Covered |
| EC-A02 | A mapped course is DRAFT/ARCHIVED | Skipped; the next linked course or library match is used | Covered |
| EC-A03 | Employee already has that course, including Completed | Skipped; no duplicate (also enforced in the database) | Covered |
| EC-A04 | Same course mapped to two KPIs that are both Critical | One assignment; the first processed KPI is recorded as the trigger; the other is skipped as "already active" | Default |
| EC-A05 | Sync re-run with unchanged data | Nothing new created | Covered |
| EC-A06 | Manager removes an auto-assignment, then the same score is re-synced | **Not recreated** (one auto-assignment per score + course); a *new* Critical cycle creates a new one | Default |
| EC-A07 | Result later corrected to met after an assignment was created | Unstarted KPI_AUTO course for that month is removed; started or finished stays | Covered |
| EC-A08 | History is loaded in bulk (first sync, or old cycles backfilled) | Only the **latest** cycle for each employee + KPI is evaluated, and only if that cycle is recent (within 2 cycles). Older history never creates assignments | Default (approved) |
| EC-A09 | A late result for an earlier cycle arrives after a later one (so a "2 in a row" streak becomes complete) | The employee's **latest** score for that KPI is re-evaluated after any change, so the streak is recognised | Default (approved) |
| EC-A10 | `consecutiveCycles = 2` but a cycle in between has no result | Streak broken (cycles must be contiguous) | Covered |
| EC-A11 | Employee completed the same course recently and misses again | The completed course is not assigned again; the next linked or library course may be | Covered |
| EC-A12 | Employee ends up with more than 5 active trainings | Manager sees an overload warning; nothing is blocked | Covered |
| EC-A13 | Course-to-KPI links change after assignments were made | Existing assignments are unaffected; links apply to future triggers | Default |
| EC-A14 | Deadline lands on a weekend/holiday | Deadline is end of that day in the configured timezone; no holiday calendar in v1 | Default |
| EC-A15 | Auto-assignment fails halfway for one employee | That score's transaction rolls back and is retried next sync; others unaffected | Covered |

## 5. Courses and content

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-C01 | Sheet says PUBLISHED but course has no content, no assessment or an invalid quiz | Stays DRAFT; `COURSE_NOT_PUBLISHABLE` | Covered |
| EC-C02 | Course archived while people are mid-course | They can finish; no new assignments or enrolments | Covered |
| EC-C03 | A content link breaks, moves or becomes private | The employee can't open it and the app doesn't detect it; HR fixes the link in the sheet. A "Report a broken link" button is planned for v1.1 | Default (approved) |
| EC-C04 | Embedding is blocked by the provider | Falls back to opening the link in a new tab | Covered (UI_SPEC 3.3) |
| EC-C05 | "Mark as viewed" clicked without watching | Possible by design; assessment is the real gate | Covered (accepted risk) |
| EC-C06 | Content link edited in the sheet | Same content item updated in place; viewed marks stay | Covered |
| EC-C07 | Content row removed from the sheet | Item set inactive; progress recalculated on active items; completed courses unaffected | Covered |
| EC-C08 | Content reordered | Position follows the sheet; viewed marks stay with the item | Default |
| EC-C09 | `courseCode` reused for a different course | The sync can't detect this and will overwrite the course; codes must never be reused (sheet runbook rule) | Default |
| EC-C10 | Quiz question edited, added or removed in the sheet | Matched by `questionNo`; removed rows inactive; attempts in progress keep their original questions | Covered |
| EC-C11 | Quiz with a correct option that is blank or a letter beyond the options | Course not publishable; row issue | Covered |
| EC-C12 | Quiz needs several correct answers | Not supported in v1 (single correct option) | Default |
| EC-C13 | Very long text, special characters, emoji, right-to-left text in titles/questions | Stored and displayed as UTF-8; layouts must wrap | Default |
| EC-C14 | Course has zero minutes/duration or none given | Allowed; duration shown as "—" | Default |

## 6. Assessments

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-AS01 | Assessment opened before all content is marked viewed | Locked with a clear message | Covered |
| EC-AS02 | Score exactly equals the pass mark | Passes | Covered |
| EC-AS03 | Employee refreshes, loses connection or the app is updated mid-quiz | Answers were autosaved on the server; the same attempt resumes | Covered (BUSINESS_RULES §7, §15) |
| EC-AS04 | Quiz opened in two tabs or on two devices | Only one in-progress attempt exists; both show the same attempt; latest saved answer per question wins | Default |
| EC-AS05 | Double click on Submit / duplicate request | Idempotent: the second request returns the first result | Default |
| EC-AS06 | Time limit expires while the person is away or offline | The attempt is auto-submitted with the answers saved so far and graded normally (unanswered = incorrect); expiry is applied when the attempt is next opened and by the daily job; it counts as a used attempt | Covered |
| EC-AS07 | Employee starts an attempt and never returns (no time limit) | Attempt stays in progress and counts as used; they resume the same attempt on return | Default |
| EC-AS08 | Pass mark setting changed during an attempt | The attempt uses the pass mark from when it started | Covered |
| EC-AS09 | Attempts exhausted | FAILED; manager notified; manager can reset attempts or reassign | Covered |
| EC-AS10 | Employee tries to retake a completed course's assessment | Not allowed; self-enrol again if a refresher is wanted | Default |
| EC-AS11 | Submission file of a disallowed type or too large | Rejected with a clear message | Covered (ARCHITECTURE §7) |
| EC-AS12 | Submission contains malware | No antivirus scanning in v1 (file types and sizes are restricted); revisit if external files are accepted (v1.1 backlog) | Default (approved) |
| EC-AS13 | Reviewer (manager) has left or been reassigned | Pending reviews follow the employee's current manager; if none, admins see them | Default |
| EC-AS14 | Manager's own submission | Graded by their manager, or admins if none; nobody grades their own work | Default |
| EC-AS15 | Grading a submission twice (two reviewers) | First grade wins; the second request is rejected (`CONFLICT`) | Default |
| EC-AS16 | Quiz answers include an option id that doesn't exist | Treated as unanswered/incorrect; request not rejected unless malformed | Default |

## 7. Assignments and manager actions

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-M01 | Manager removes an assignment while the employee is in the course | Employee's next save shows a clear "removed by your manager" message (`ASSIGNMENT_NOT_ACTIVE`); history kept | Covered (BUSINESS_RULES §15) |
| EC-M02 | Manager sets a deadline in the past | Rejected | Covered |
| EC-M03 | Manager extends a deadline after the employee is overdue | Allowed; status no longer overdue; new reminders based on the new deadline | Covered |
| EC-M04 | Manager tries to edit another manager's team member | Forbidden (403) | Covered |
| EC-M05 | Manager assigns a course the employee already has active | Rejected (`ASSIGNMENT_ALREADY_ACTIVE`) | Covered |
| EC-M06 | Employee self-enrols in a course they completed before | Allowed (new refresher assignment) | Default |
| EC-M07 | Employee is cancelled (set inactive) with an attempt in progress | Assignment CANCELLED; attempt kept for history; no further saves | Covered |
| EC-M08 | Manager resets attempts when the deadline has passed | Allowed; deadline can also be extended | Default |
| EC-M09 | Employee changes managers mid-course | New manager sees the assignments; old manager loses access | Default |
| EC-M10 | Swap course on an assignment that has progress | Old assignment REMOVED (reason "Replaced"); new assignment starts fresh | Covered |

## 8. Impact tracking

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-I01 | No later results exist yet | Impact shows "waiting for next result" | Covered |
| EC-I02 | A result exists for the same cycle in which the course was completed | Ignored; only later cycles count | Covered |
| EC-I03 | A cycle is skipped (no result) after completion | The next available later result fills the slot | Default |
| EC-I04 | A result value is corrected after impact was computed | Impact is recomputed | Covered |
| EC-I05 | Several courses completed for the same KPI in the same cycle window | Each course keeps its own impact record, and the views show per-KPI and per-course results with an overlap note and count so averages aren't read as separate effects | Covered |
| EC-I06 | Small sample sizes (e.g. 1 or 2 people) | Show the sample size; avoid presenting a "trend" for very small n | Covered |
| EC-I07 | KPI target changed between baseline and after-result | Comparison uses achievement percentages, which are normalised to each result's own target | Default |

## 9. Notifications and scheduled jobs

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-N01 | Daily job runs twice or a deploy restarts it | No duplicate notifications (`dedupeKey`) | Covered |
| EC-N02 | Deadline changed after reminders were sent | Reminders are re-created for the new deadline | Covered |
| EC-N03 | Email provider is down or an address bounces | In-app notification is still created; email failure recorded and retried at most a few times; action never rolled back | Covered |
| EC-N04 | Many scores change for one employee in one sync | One summary notification per employee per sync | Covered |
| EC-N05 | 105 welcome emails | Held until the admin sends them, then throttled (default 20 per minute) with progress and failures shown | Covered |
| EC-N06 | Employee opted out of non-critical emails | Critical emails still sent | Covered |
| EC-N07 | Daily job missed (outage) | Next run catches up; overdue alerts are sent once; reminders that are already past are skipped | Default |
| EC-N08 | Notification for an employee who just became INACTIVE | Not created | Default |

## 10. Dashboards and reports

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-D01 | No data yet (new department, first week) | Clear empty states with a hint | Covered |
| EC-D02 | Divisions by zero (no assignments, no attempts) | Show "—" instead of 0% or errors | Default |
| EC-D03 | Inactive users | Excluded from active metrics; included only when "include former employees" is ticked | Covered |
| EC-D04 | Sync is stale or failing | Historical. Dashboards no longer show a last-synced label or stale banner | Covered |
| EC-D05 | Manager with no reports | Empty team views | Default |
| EC-D06 | Heatmap on a phone | One card per person listing KPIs vertically | Covered (UI_SPEC) |
| EC-D07 | Large exports (many thousands of rows) | Streamed or paginated; request timeout handled | Default |
| EC-D08 | Excel formula injection in exported cells (values starting with `=`, `+`, `-`, `@`) | Prefixed with an apostrophe/sanitised on export | Default |
| EC-D09 | Timezone differences between server and users | All dates formatted in the configured timezone | Covered |

## 11. Security and access

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-X01 | Someone with edit access to the `Users` tab makes themselves ADMIN | Prevented by permissions (`Users` tab editable by **HR only**); any role change is audited and **alerts all admins** | Covered (SHEET_SYNC §9) |
| EC-X02 | Someone edits their own KPI results in `Actuals` | `Actuals` is editable by HR only; changes are audited in the app and visible in Google version history | Covered (SHEET_SYNC §9) |
| EC-X03 | Password reset requested for unknown or inactive email | Same response as for a valid one; no email for inactive users | Covered |
| EC-X04 | Reset token reused or expired | Rejected | Covered |
| EC-X05 | Employee guesses another employee's IDs in URLs or API calls | Authorization in services returns 403/404; tested for every scoped endpoint | Covered |
| EC-X06 | Deactivated user keeps a valid session | Rejected on the next request (status check) | Covered |
| EC-X07 | Brute-force login attempts | Rate limiting on login/reset; generic error messages | Covered |
| EC-X08 | Cron endpoint called without the secret | 401 | Covered |
| EC-X09 | "Sync now" abused (spamming) | Admin only; 1 per minute | Covered |
| EC-X10 | Personal-data erasure request | No automatic erasure in v1; handled as a documented manual database operation | Covered (BUSINESS_RULES §8) |
| EC-X11 | A person is both an admin and a manager/employee | Needs two accounts with different emails (email is unique), two rows in the Users tab | Covered (BUSINESS_RULES section 12) |

## 12. Live changes and releases

| ID | Situation | Expected behaviour | Status |
|---|---|---|---|
| EC-L01 | Deploy while people are using the app | Rolling deploy, no logouts, answers already saved, "new version available" banner | Covered |
| EC-L02 | Migration fails halfway | Stop the release, restore from the pre-release backup if needed, roll back the app (migrations are additive so the old build still works) | Covered |
| EC-L03 | Old browser tab runs old code against the new server | Version check banner prompts a refresh; APIs stay backwards-compatible within a release cycle | Default |
| EC-L04 | A new column is needed in the sheet | Add it to the sheet first (extra columns are ignored), then release the code | Covered |
| EC-L05 | A column must be renamed in the sheet | Treated as a release: update sync, test on staging sheet, change the real sheet and deploy together | Covered |
| EC-L06 | Feature turned on for one department first | Feature flag by department | Covered |
| EC-L07 | Release during results-loading days | Avoided; release windows are early morning or evening, away from the first days of a cycle | Covered |

## Changes made in this round

1. **New documents:** `Problem statement.md`, `Engineering.md`, `edge-cases.md`.
2. **`BUSINESS_RULES.md` §5 (approved in round 3):** auto-assignment now evaluates the employee's **latest** score for a KPI after any change (EC-A09), and applies a **staleness guard** so bulk-loaded history never assigns training (EC-A08).
3. **`SHEET_SYNC.md` (approved in round 3):** a sync that would leave no ACTIVE admin is stopped (`SAFETY_STOP_NO_ADMIN`, EC-S18); new informational code `STALE_CYCLE`.
4. **Indexes:** README, Cursor master prompt, Cursor rules, build plan and testing doc now point to the new documents and require tests for covered edge cases.
5. `RELEASE_MANAGEMENT.md` and the "in-flight" rules (server-side answer autosave, pass mark snapshot, inactive content items, "What's new") are included in this version of the pack.

## Decisions needed

**All questions are now resolved** (Q1 to Q12). Open items remain only as v1.1 backlog ideas.

| # | Question | Recommended default |
|---|---|---|
| Q1 | ~~Typos and half-entered rows triggering training~~ | **Decided (best practice):** `Actuals` has a required `final` column; only `TRUE` rows count |
| Q2 | ~~Email changes~~ | **Decided (best practice):** `employeeCode` is the stable identity; email updated in place |
| Q3 | ~~Late results after a transfer~~ | **Decided:** optional `department` column on `Actuals` |
| Q4 | ~~First load: welcome emails~~ | **Decided:** held until an admin sends them; throttled sending |
| Q5 | ~~Results for an unfinished cycle~~ | **Decided (best practice):** only ended cycles are processed |
| Q6 | ~~Leave handling~~ | **Decided:** not in v1; managers extend deadlines; v1.1 backlog |
| Q7 | ~~Repeat training after recent completion~~ | **Decided:** assign again, no cooldown; manager sees "previously completed on" |
| Q8 | ~~Broken content links~~ | **Decided:** "Report a broken link" button in v1.1 |
| Q9 | ~~Quiz time limit expires~~ | **Decided:** auto-submit and grade the saved answers |
| Q10 | ~~Antivirus scanning~~ | **Decided:** not in v1; revisit if external files are accepted |
| Q11 | ~~Double-counted impact~~ | **Decided:** report per KPI and per course with an overlap note |
| Q12 | ~~Who may edit which tabs; role-change alerts~~ | **Decided:** HR only for `Users`, `Departments`, `Actuals` and course tabs; managers only for their own KPI rows; every role change alerts all admins (confirm the KPI-row and delegation details with HR) |

When these are answered, the matching rows above move from **Open** to **Default** or **Covered**, and the relevant docs get updated.

## Changes made in round 2 (decisions Q1, Q4, Q5, Q12)

1. **Q1:** `Actuals` gets a required `final` column; only `TRUE` rows are processed (new info codes `NOT_FINAL`, `FINAL_WITHDRAWN`). Added EC-K19 to EC-K21.
2. **Q5:** only cycles that have **ended** are processed (`CYCLE_NOT_ENDED`, replacing `FUTURE_CYCLE`).
3. **Q4:** welcome emails are held (`welcomeEmailsMode = HOLD`); admin "Send welcome emails" action with throttling; new field `welcomeSentAt`; new endpoint `POST /users/welcome-emails/send`.
4. **Q12:** new section 9 in `SHEET_SYNC.md` listing who may edit which tab; new `ROLE_CHANGED_ALERT` notification to all admins on any role change.
5. Updated: `BUSINESS_RULES`, `SHEET_SYNC`, `DATABASE_SCHEMA`, `API_SPEC`, `UI_SPEC`, `ARCHITECTURE`, `BUILD_PLAN`, `TESTING`, `Engineering`, `Problem statement`.

## Changes made in round 3 (approvals and Q2, Q3, Q6 to Q11)

1. **Approved:** the "evaluate the latest score" and staleness-guard rules for auto-assignment, and the rule that stops a sync from leaving no active admin. The `[Proposed]` labels are removed.
2. **Q2:** `employeeCode` is the stable identity; a changed email is updated in place (`USER_EMAIL_CHANGED`, admins notified); same email with a different code is rejected (`EMPLOYEE_CODE_MISMATCH`).
3. **Q3:** optional `department` column on `Actuals`.
4. **Q6, Q8, Q10:** moved to a documented v1.1 backlog (leave and holiday handling, broken-link report button, antivirus scanning).
5. **Q7:** no cooldown; manager sees "Previously completed on".
6. **Q9:** an expired quiz is auto-submitted with saved answers and graded.
7. **Q11:** impact shown per KPI and per course with an overlap note.
8. Updated: `BUSINESS_RULES`, `SHEET_SYNC`, `UI_SPEC`, `BUILD_PLAN`, `TESTING`, `DECISIONS`, `README`.
