# Release and Change Management

How the tool is changed safely **after** it is live with real users. Principle: **nobody edits production directly.** Every change follows: develop → test on staging → approve → release (with backup and rollback plan).

## 1. Environments

| Environment | Purpose | Data | Google Sheet |
|---|---|---|---|
| Local | Development | Fixture data | Fake `SheetReader` |
| Staging | Test every change exactly like production | Copy of production structure with **anonymised or fake** data | A separate **test sheet** (own `GOOGLE_SHEET_ID`) |
| Production | Real users | Real data | The real sheet |

- Each environment has its own database, secrets, `CRON_SECRET`, `NEXTAUTH_SECRET` and email settings. Staging must **never email real employees** (use a mail sink such as Mailpit/Mailtrap, or an allow-list of test addresses).
- Staging shows a visible "STAGING" banner.

## 2. Code workflow

- `main` = what is (or is about to be) in production. Protected: no direct pushes.
- Work happens on short-lived branches → pull request → review by a second person (or the product owner for the checklist) → merge.
- CI must pass before merge: lint, typecheck, unit/integration tests, e2e smoke tests.
- Merge to `main` auto-deploys to **staging**. Production is a **manual, approved release** from a tagged commit.

## 3. Versioning and changelog

- Semantic versions: `MAJOR.MINOR.PATCH` (e.g. `1.0.0` launch; `1.1.0` new features; `1.0.1` bug fixes). Git tag per release.
- `CHANGELOG.md` updated in every release (Added / Changed / Fixed / Removed) and a short plain-language **release note** for users.
- The running version is visible: `APP_VERSION` env var shown in the footer and returned by `GET /api/health` together with DB connectivity and last sync status.

## 4. Changing existing features without disrupting users

1. Write or update the requirement in the docs first (`BUSINESS_RULES.md`, `API_SPEC.md`, etc.) and record the decision in `DECISIONS.md`.
2. Build on a branch; add or update tests.
3. Verify on staging with realistic data; product owner and one pilot user sign off.
4. Release in a **low-usage window** (early morning/evening), announce it beforehand.
5. After release, run the post-release checks (section 9) and watch errors for 30 minutes.

**Changes that need no release at all**
- KPIs, targets, users, courses, quiz questions, links and results: edit the Google Sheet (picked up by the next sync).
- Pass mark, overload threshold, reminder days, timezone, sync safety stop: admin Settings page (audited).

## 5. Database changes on live data (expand and contract)

Rules for every Prisma migration once production has data:

1. **Backup first.** Automatic snapshot immediately before each production migration.
2. **Additive first (expand):** add new tables/columns as nullable or with defaults; deploy code that works with both old and new shape.
3. **Backfill** in a separate, re-runnable script if data must be filled.
4. **Switch** the code to the new shape in the next release.
5. **Remove old columns/tables (contract)** only in a later release, after at least one stable release cycle.
6. Never rename or drop a column in the same release that stops using it. Never edit an already-applied migration file. Always test the migration on a **copy of production data** on staging first.
7. Migrations run with `prisma migrate deploy` as a release step, not at app start.
8. Long-running migrations (large indexes) use `CREATE INDEX CONCURRENTLY` in a raw migration.

## 6. Introducing new features

- Each new feature starts as a written requirement and a ticket, goes through the workflow in section 2, and is listed in the changelog.
- **Release often and small:** a planned release every 2 to 4 weeks, plus hotfixes. Smaller releases are easier to test and to undo.
- **Feature flags** for risky or large features: stored in the `Setting` table as `featureFlags` (`{ "learningPaths": { "enabled": false, "departments": [] } }`). Helper `isFeatureEnabled(flag, actor)`. A flag can be on for admins only, one pilot department, then everyone. Remove the flag once stable.
- Roadmap items from the PRD (certificates, learning paths, integrations, advanced analytics) follow this same process.

## 7. Releasing to production

**Pre-release checklist**
- [ ] CI green on the release commit; staging tested and signed off
- [ ] `CHANGELOG.md` and release note ready; version tag created
- [ ] Database backup taken and verified (or automatic snapshot confirmed)
- [ ] Migrations reviewed (additive; tested on a production-like copy)
- [ ] Env var changes applied to production (compare `.env.example`)
- [ ] Rollback plan understood by the person releasing
- [ ] Users informed if there will be any downtime (aim for none)

**Release steps**
1. Pause nothing manually: the sync and daily job are idempotent, so a short overlap is safe. If a migration is heavy, set `SYNC_PAUSED=true` for the duration (sync endpoint returns early).
2. Back up the database.
3. Run `prisma migrate deploy`.
4. Deploy the tagged build (platform keeps the previous build available for instant rollback).
5. Run post-release checks.

**Post-release checks (smoke test)**
- `/api/health` returns OK with the new version and DB connected
- Log in as employee, manager and admin; open each dashboard
- Run **Sync now** on the Sync page and confirm SUCCESS with no new issues
- Open one course and one assessment
- Check the error dashboard/logs for new errors

## 8. Rollback and hotfix

- **App rollback:** redeploy the previous tagged build (target: under 10 minutes). Because migrations are additive, the previous build still works with the new schema.
- **Data rollback:** only if a migration or bug corrupted data: restore from the pre-release backup (point-in-time recovery if the host supports it). The sheet remains the master for sheet-managed data, so re-running a sync rebuilds those tables; app-owned data (assignments, attempts, grades, impact) comes from the backup.
- **Hotfix:** branch from the production tag, fix, run the full test suite, test on staging, release with product-owner approval on a fast track, then merge back to `main`.
- **Incident basics:** note what happened, impact, fix and prevention in `docs/INCIDENTS.md` after any production issue.

## 9. Updates and upgrades

- **Dependencies** (Next.js, Prisma, libraries): reviewed monthly with automated PRs (Dependabot/Renovate); each batch tested on staging. Security patches are released as soon as tested.
- **Runtime upgrades** (Node.js, PostgreSQL): planned maintenance with a staging rehearsal, a backup and a rollback plan. Stay on supported versions.
- **Google Sheet structure changes** (the sync depends on tab and column names):
  - Adding a column: safe (extra columns are ignored); add it to the sheet first, then release code that reads it.
  - Renaming/removing a tab or column: treat as a release. Update the sync, test on the staging sheet first, then change the production sheet and deploy together.
  - Header problems surface as `TAB_HEADER_MISSING` on the Sync page instead of silent failures.
- **Data is preserved across versions:** users, scores, assignments, attempts, grades and history are never wiped by an upgrade; sync never deletes.

## 10. Backups and monitoring

- Daily automated database backups, retained at least 30 days; extra snapshot before each release.
- **Restore test** before go-live and every quarter (restore into staging and run the smoke test).
- Monitoring: uptime check on `/api/health`, error tracking (e.g. Sentry), alerts when a sync is FAILED or older than 3 intervals (already built into the Sync banner and admin emails), and an alert if the daily job did not run.

## 11. Roles and approvals

| Role | Responsibility |
|---|---|
| Product owner (Rutvi) | Approves scope of each release and signs off on staging |
| Developer(s) | Build, test, prepare the release, perform the deploy and rollback |
| Pilot user / tester | Verifies on staging |
| Admin (HR) | Maintains the sheet and settings, watches the Sync page, communicates changes to employees |

Emergency changes: product owner approval can be given by message, but the same tests and staging check still apply.

## 12. Go-live readiness checklist

- [ ] Staging environment + staging sheet working, with non-emailing mail setup
- [ ] CI/CD: auto-deploy to staging, manual approved release to production
- [ ] Rollback rehearsed once on staging
- [ ] Backups running; restore tested
- [ ] Monitoring and alerts configured; `/api/health` live
- [ ] `CHANGELOG.md`, versioning and release-note template in place
- [ ] Feature-flag helper available
- [ ] Release calendar and approvers agreed
- [ ] `DEPLOYMENT.md` and `SHEET_RUNBOOK.md` completed

## 13. Making changes while people are using the app

Details of what happens to someone mid-activity are in `BUSINESS_RULES.md` §15. The principles:

1. **Nothing important lives only in the browser.** Quiz answers, viewed marks and submissions are saved to the server as the user goes, so a deploy, refresh or dropped connection loses nothing.
2. **Deploys don't log anyone out.** Sessions are stateless tokens; a rolling deploy keeps serving requests while new instances start. Course videos and documents are external links (YouTube, Drive), so they play through any deploy.
3. **Open tabs are told about updates.** After a release, a banner says "A new version is available, refresh when you're ready" (the user is never interrupted mid-quiz).
4. **Long-running rules are snapshotted.** An attempt keeps its questions and pass mark from when it started; a score keeps the target from when it was recorded. Settings and sheet changes affect only what starts afterwards.
5. **Background jobs are safe to overlap or repeat.** The sync and daily job are idempotent, work in small transactions and can be paused (`SYNC_PAUSED`).
6. **Maintenance is announced.** Admins can show a maintenance banner in advance; planned maintenance windows are outside working hours.
7. **Users hear about changes.** Each release shows a one-time "What's new" prompt from the changelog and keeps a history at `/whats-new`; the footer shows the version.
8. **If something does go wrong,** roll back the app (previous build), restore data only if needed, and write it up in `INCIDENTS.md`.

**Safe times to release:** early morning (before 9:00 IST) or evening; avoid the days the monthly results are loaded into the sheet and the first days of a cycle, when most syncs and training assignments happen.
