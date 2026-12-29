# Sheet sync history

Cleanup on 2026-12-29: leftover sheet sync code, settings, Google Sheet environment variables, and sync history screens are removed. The app remains the master for departments, users, KPIs, courses, and results. Recovery uses database backups.

Historical `SyncRun` and `SyncIssue` rows stay in the database. `KpiScore.syncRunId` stays. No table or column is dropped. The audit log still lists earlier sync actions. `POST /api/sync/scores/:id/auto-assign` stays, because it re-runs auto-assign and impact for one score.

The earlier sync specification is no longer an operating guide. Sheet access, planners, `runSync`, `/admin/sync`, `/api/cron/sync`, `/api/sync/run`, `/api/sync/runs`, and `/api/sync/status` are gone.
