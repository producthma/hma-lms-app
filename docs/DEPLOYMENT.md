# Deployment

The app runs on Vercel with Supabase Postgres. It does not run background workers. Scheduled jobs are HTTP endpoints.

## Environment variables

Copy `.env.example`. Production and staging each need their own values.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection for this environment |
| `DATABASE_URL_TEST` | Local test database only. Tests and e2e never use `DATABASE_URL` |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET` | Sign-in |
| `APP_BASE_URL` | Public URL, also used for the Origin check |
| `APP_TIMEZONE` | Default `Asia/Kolkata` |
| `APP_ENV` | `local`, `staging`, or `production`. Staging shows a banner and does not email real users |
| `APP_VERSION` | Shown in the footer and `GET /api/health` |
| `SYNC_PAUSED` | `true` pauses sheet sync during a heavy migration |
| `CRON_SECRET` | Bearer secret for cron routes |
| `EMAIL_ALLOWLIST` | Comma-separated addresses that may receive email outside production |
| `SMTP_*` | Production mail |
| `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` | Read-only sheet access |
| `SHEET_URL` | Optional link on the Sync page |
| `STORAGE_DRIVER=s3` plus `S3_*` | Submission files. Vercel refuses local disk |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Production seed only |

## Migrations

Migrations run as a release step, not when the app starts:

```bash
npx prisma migrate deploy
```

Take a database backup immediately before a production migration. Do not edit an applied migration. Phase 10 adds no migration.

## Production seed

The development seed (`npm run db:seed`) loads a fixture sheet and must not be run against production.

Production seed writes setting defaults and one admin:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_NAME="HR Admin" ADMIN_PASSWORD=... npx tsx prisma/seed-production.ts
```

Everyone else is created by the first sheet sync. Welcome emails stay held until an admin sends them.

## Backups

- Daily automated backups, kept at least 30 days.
- Extra snapshot before each production release.
- Restore test before go-live and every quarter: restore into staging and run the smoke checks in `RELEASE_MANAGEMENT.md`.
- Sheet-managed data can be rebuilt by running sync again. Assignments, attempts, grades, and impact come from the backup.

## Cron schedules

Call both with `Authorization: Bearer $CRON_SECRET`.

- `POST /api/cron/sync` every 10 minutes.
- `POST /api/cron/daily` once a day at 08:00 Asia/Kolkata (02:30 UTC).

```bash
curl -X POST "$APP_BASE_URL/api/cron/sync" -H "Authorization: Bearer $CRON_SECRET"
curl -X POST "$APP_BASE_URL/api/cron/daily" -H "Authorization: Bearer $CRON_SECRET"
```

On Vercel, point two cron jobs at those paths. A missing or wrong secret returns 401. `SYNC_PAUSED=true` makes sync return without starting a run.

## Storage

Submission files only. Set `STORAGE_DRIVER=s3` and the `S3_*` variables. Course content stays as links. Local disk is for development and is refused on Vercel.

## Health

`GET /api/health` returns the version, database connectivity, and last sync status. Point the uptime check at this path.
