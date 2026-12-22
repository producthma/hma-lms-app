# Deployment crons

The app does not run background workers. Both scheduled jobs are HTTP endpoints. Call them with `Authorization: Bearer $CRON_SECRET`. A missing or wrong secret returns 401.

## Sheet sync

`POST /api/cron/sync` every 10 minutes (`SYNC_INTERVAL_MINUTES`, default 10).

The handler runs the same sync as **Sync now**. A second call while a run is in progress is rejected. The run lock expires after 15 minutes.

## Daily job

`POST /api/cron/daily` once a day at 08:00 in `APP_TIMEZONE` (default Asia/Kolkata). That is 02:30 UTC while India is on IST.

The job:

- sends a 7-day reminder and a 1-day reminder for active assignments that are not waiting for review
- sends one overdue notice to the employee and their manager
- deletes password tokens that expired more than 30 days ago

Reminder keys include the deadline, so changing a deadline sends the reminder again. Running the job twice does not send the same notice twice.

## Example

```bash
curl -X POST "$APP_BASE_URL/api/cron/sync" -H "Authorization: Bearer $CRON_SECRET"
curl -X POST "$APP_BASE_URL/api/cron/daily" -H "Authorization: Bearer $CRON_SECRET"
```

On Vercel, point two cron jobs at those paths and send the same bearer header. Do not start a long-running process.
