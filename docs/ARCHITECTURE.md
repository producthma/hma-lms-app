# Architecture

## 1. Stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 14+ (App Router), TypeScript strict | Single deployable app |
| DB | PostgreSQL 15+ | |
| ORM | Prisma | Migrations via `prisma migrate` |
| Auth | NextAuth.js (Credentials provider), JWT session | bcrypt password hashes (cost 12) |
| Validation | Zod | One schema per endpoint, shared by client and server |
| UI | Tailwind CSS + shadcn/ui + lucide-react | |
| Charts | Recharts | |
| Forms | React Hook Form + Zod resolver | |
| Data fetching | TanStack Query on client; server components for first load | |
| Email | Nodemailer (SMTP) behind a `Mailer` interface | Console transport in dev |
| Google Sheets | `googleapis` (Sheets API, readonly scope) behind a `SheetReader` interface | One-way sync, see `SHEET_SYNC.md` |
| File storage | `StorageProvider` interface: local disk (dev), S3-compatible (prod) | **Only for employee submission files**; course content is links |
| Scheduled jobs | Authenticated route `/api/cron/daily` triggered by platform cron | Secret in `CRON_SECRET` |
| CSV/Excel | `papaparse`, `exceljs` | Report exports and the sync issues CSV (no data import from files) |
| Tests | Vitest (unit/integration), Playwright (e2e) | |
| Lint/format | ESLint, Prettier | |

## 2. Folder structure

```
/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login, forgot-password, reset-password
│  │  ├─ (app)/                      # authenticated layout with role-based nav
│  │  │  ├─ dashboard/               # employee
│  │  │  ├─ kpis/
│  │  │  ├─ training/ [assignmentId]/
│  │  │  ├─ library/ [courseId]/
│  │  │  ├─ assessments/[attemptId]/
│  │  │  ├─ notifications/
│  │  │  ├─ manager/ (dashboard, team, kpis, assignments, reviews)  # no score entry
│  │  │  └─ admin/ (dashboard, users, departments, courses, sync, reports, settings, audit-log)  # users/departments/courses are read-only
│  │  └─ api/                        # route handlers (thin)
│  ├─ server/
│  │  ├─ services/                   # all business logic lives here
│  │  │  ├─ auth.service.ts
│  │  │  ├─ user.service.ts
│  │  │  ├─ department.service.ts
│  │  │  ├─ kpi.service.ts
│  │  │  ├─ sheetSync/                # SheetReader, parsers per tab, validators, applyX per entity, runSync
│  │  │  ├─ score.service.ts          # scoring + snapshot logic used by sync (no manual entry)
│  │  │  ├─ course.service.ts
│  │  │  ├─ assignment.service.ts
│  │  │  ├─ autoAssign.service.ts
│  │  │  ├─ assessment.service.ts
│  │  │  ├─ impact.service.ts
│  │  │  ├─ notification.service.ts
│  │  │  ├─ dashboard.service.ts
│  │  │  ├─ report.service.ts
│  │  │  └─ audit.service.ts
│  │  ├─ policies/                   # authorization (who can do what on which record)
│  │  ├─ lib/ (db.ts, mailer.ts, storage/, cycles.ts, scoring.ts, errors.ts, settings.ts)
│  │  └─ jobs/ (dailyJob.ts)
│  ├─ schemas/                       # Zod schemas (shared client/server)
│  ├─ components/ (ui/ = shadcn, shared/, charts/, dashboards/, forms/)
│  ├─ hooks/
│  └─ lib/ (utils, formatters, constants)
├─ tests/ (unit/, integration/, e2e/)
├─ docs/
└─ .cursor/rules/
```

## 3. Layering rules

1. **Route handlers are thin:** authenticate → validate with Zod → call a service → return the response envelope. No Prisma calls and no business rules in handlers.
2. **Services own logic and transactions.** Multi-step writes (save score + auto-assign + notify, remove user, complete assignment) use `prisma.$transaction`. Notifications' emails are sent **after** commit.
3. **Policies own authorization.** Every service entry point receives an `actor` (`{id, role, departmentId}`) and calls a policy such as `canViewUser(actor, targetUserId)`. Never trust role from the client.
4. **Pure functions for calculations:** `scoring.ts` (achievement, status), `cycles.ts` (cycle keys, boundaries, parsing). Unit-test these heavily.
5. **Sheet-managed data is written only by the sync services** (`src/server/services/sheetSync`). No API route, page or other service may create/update users, departments, KPIs, courses, questions, links or scores.
6. **No duplicated rules:** business constants (default deadline, pass %, overload N) come from the `Setting` table via `settings.ts` with defaults in code.

## 4. Authentication and sessions

- Credentials login (email + password). JWT session containing `userId`, `role`, `departmentId`.
- Inactive users cannot log in (check `status` on login **and** in the session callback so deactivation takes effect immediately).
- Password reset and first-time "set password" use `PasswordResetToken` (random 32-byte token, store SHA-256 hash, 60-minute expiry for reset, 7 days for welcome, single use).
- New users get a welcome email with a set-password link **only when an admin sends it** (held by default; no plain passwords emailed).
- Rate-limit login and reset endpoints (simple in-memory or DB-based limiter is enough at this scale).
- Middleware protects `(app)` routes and enforces role prefixes: `/manager/*` needs MANAGER or ADMIN; `/admin/*` needs ADMIN.

## 5. Authorization model (summary; matrix in `API_SPEC.md`)

- **Employee:** own data only.
- **Manager:** own data + data of users where `user.managerId = manager.id` (their team) + their department's KPIs.
- **Admin:** everything.
- Helper: `getTeamUserIds(actor)`; all list queries for managers must filter by it. Add an integration test for every manager-scoped endpoint proving another manager's team is invisible.

## 6. API conventions

- JSON REST under `/api`. Success: `{ "data": ... , "meta"?: {page,pageSize,total} }`. Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details"?: ... } }`.
- Error codes: `UNAUTHENTICATED`(401), `FORBIDDEN`(403), `NOT_FOUND`(404), `VALIDATION_ERROR`(422), `CONFLICT`(409), `BUSINESS_RULE`(422), `RATE_LIMITED`(429), `INTERNAL`(500).
- Pagination `?page=1&pageSize=25` (max 100). Sorting `?sort=field:asc`.
- Dates in ISO 8601 UTC in the API; the UI formats in the configured timezone.
- Every mutating endpoint writes an `AuditLog` row where `BUSINESS_RULES.md` says so.

## 7. Files and storage

- Course content is **links from the sheet** (YouTube, Drive, PDFs): the app stores URLs only, no media hosting.
- The only uploads are employee **submission files** (pdf/doc/docx/png/jpg/zip, max 20 MB) via `StorageProvider.put`.
- Files are **never public**. Serve through `/api/files/[key]` after an access check (owner, their manager, admin).

## 8. Email

- `Mailer.send({to, subject, html, text})`. Templates in `src/server/lib/emailTemplates/`. One layout, simple text-first HTML.
- Email is sent from the notification service; failure to send must **not** roll back the business action (log and mark `emailError`).

## 9. Scheduled jobs

- `POST /api/cron/sync` every 10 minutes: the Google Sheets sync (`SHEET_SYNC.md`).
- `POST /api/cron/daily` once a day at 08:00 in the configured timezone: reminders, overdue alerts, token cleanup (`BUSINESS_RULES.md` §10).

Both use `Authorization: Bearer $CRON_SECRET` and must be **idempotent**.

## 10. Environment variables

```
DATABASE_URL=
NEXTAUTH_URL=
NEXTAUTH_SECRET=
APP_BASE_URL=
APP_TIMEZONE=Asia/Kolkata
APP_ENV=local                   # local | staging | production (staging never emails real users)
APP_VERSION=
SYNC_PAUSED=false               # set true during heavy migrations
CRON_SECRET=
SMTP_HOST= SMTP_PORT= SMTP_USER= SMTP_PASS= SMTP_FROM=
GOOGLE_SHEET_ID=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_PRIVATE_KEY=
SHEET_URL=                      # optional, shown as a link in the admin UI
SYNC_INTERVAL_MINUTES=10
STORAGE_DRIVER=local            # local | s3 (submission files only)
STORAGE_LOCAL_DIR=./uploads
S3_ENDPOINT= S3_REGION= S3_BUCKET= S3_ACCESS_KEY= S3_SECRET_KEY=
```
Provide `.env.example`. Never commit `.env`.

## 11. Security checklist

- Hash passwords (bcrypt), never log secrets or tokens.
- Authorization check in the service layer for **every** read and write.
- Validate all input with Zod; limit upload sizes and types; sanitize filenames.
- CSRF is covered by NextAuth for auth routes; for mutating API routes use same-site cookies and check `Origin`.
- Security headers via `next.config.js` (HSTS, X-Content-Type-Options, frame-ancestors none).
- Users are never hard-deleted (status `INACTIVE`); the sync never deletes anything.
- The Google service account has **Viewer / readonly** access only; keep its key in a secret store, never in the repo.
- KPI/score data is sensitive: employees see only their own; managers only their team.

## 12. Non-functional targets

- Dashboards under 3 s for up to 200 users: use indexed queries, aggregate in SQL/`groupBy`, avoid N+1.
- Daily DB backup (document in deployment notes).
- Accessibility: WCAG AA basics (labels, focus states, contrast, keyboard nav, table captions).
- Responsive down to mobile browsers.
