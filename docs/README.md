# KPI-Linked Training & Performance Tool

Internal HR web app (~105 employees, 7+ departments) where **KPI scores drive training**.
The **app is the master** for users, departments, KPIs, courses and KPI results. Sheet sync no longer applies. The app calculates scores from the raw results entered in the app. When a score falls below a KPI's threshold, the app **auto-assigns** the mapped courses. Employees complete the content and pass an assessment. Dashboards for employees, managers and admins show progress, gaps and before/after impact.

This repo is meant to be built with **Cursor**. Everything the AI needs is in this folder.

## Document index

| File | Purpose | Read it when |
|---|---|---|
| `docs/Problem statement.md` | Why we are building this: problem, users, goals, scope, risks | Start here |
| `docs/Engineering.md` | Engineering overview: architecture, decisions, modules, security, delivery plan | Orientation for developers |
| `docs/edge-cases.md` | Unusual situations, expected behaviour, and open decisions (Q1 to Q12) | Writing logic and tests |
| `docs/SHEET_SYNC.md` | Sheet sync history after cleanup: what was removed, and which historical rows stay | Checking leftover sync history |
| `docs/ARCHITECTURE.md` | Stack, folder structure, layering, conventions, env vars | Scaffolding and any structural decision |
| `docs/DATABASE_SCHEMA.md` | Full Prisma schema + constraints and indexes | Building models, migrations, seed |
| `docs/BUSINESS_RULES.md` | KPI scoring formulas, in-app results, auto-assignment engine, assessments, user lifecycle, impact tracking, cron jobs | Writing any service logic. **Source of truth for behaviour** |
| `docs/API_SPEC.md` | Every endpoint, role access, request/response shape | Building route handlers and API clients |
| `docs/UI_SPEC.md` | Routes, screens, dashboard widgets, components, states | Building pages |
| `docs/UI_GUIDE.md` | Heading, spacing, radius, button, table, card, and status standards | Styling pages and shared UI |
| `docs/BUILD_PLAN.md` | Phased task checklist with acceptance criteria | Planning and tracking work |
| `docs/RELEASE_MANAGEMENT.md` | Staging/production, releases, rollback, DB migration rules, upgrades, feature flags, backups | Planning go-live and every change after it |
| `docs/TESTING.md` | Test strategy and the must-have test cases | Writing tests |
| `.cursor/rules/*.mdc` | Cursor rules, loaded automatically | Always on |

## Product department script

`npm run add-product-department` prints a dry run. It does not write. `npm run add-product-department -- --apply --actor-email <admin email>` creates the Product department, Sabir and the three employees, 17 monthly KPIs with the Q1 2027 targets, and the exclusions. Apply reads existing rows first, writes the missing ones in one transaction with a 120 second timeout, and prints exactly what it wrote. A failed apply reports that nothing was written. A second run skips rows that already exist. It does not change or delete existing data, and it does not set passwords. After apply, send each new user the welcome email from Users.

## Reason backfill

`npm run backfill-reasons` prints a dry run. It does not write. `npm run backfill-reasons -- --apply` copies the latest earlier correction reason onto a confirmed score whose note is empty. It never deletes a reason and never overwrites a note that is already filled. A second run skips those scores. The app already reads both places, so the script is optional.

The product source of truth is the PRD (FR-1 to FR-36). Where this pack makes a decision the PRD left open, it is marked **[Decision]**.

## How to use this with Cursor

1. Create an empty repo folder and copy this whole pack into it (keep `.cursor/` and `docs/`).
2. Open the folder in Cursor. Check that the rules show up under *Settings → Rules*.
3. Paste your master prompt into a new Agent chat (the prompts are kept outside this repo). It tells Cursor to read the docs in this folder.
4. Run **one phase at a time** (Phase 0, Phase 1, ...). Finish each phase's acceptance checks before starting the next.
5. After each phase, tick the boxes in `docs/BUILD_PLAN.md`, commit, and start a **new chat** for the next phase so context stays clean.
6. If Cursor drifts from the docs, tell it: *"Re-read docs/BUSINESS_RULES.md section X and fix."*

## Tech stack (defaults, since there were no constraints)

Next.js (App Router) + TypeScript, PostgreSQL + Prisma, NextAuth (credentials), Tailwind + shadcn/ui, Recharts, Zod, React Hook Form, TanStack Query, Nodemailer (SMTP), Vitest + Playwright. Details in `docs/ARCHITECTURE.md`.

## Decisions made on top of the PRD

- **[Decision]** The app is the master for departments, users, KPIs, courses, quiz questions, KPI→course links and KPI results. Sheet sync no longer applies. Recovery uses database backups.
- **[Decision]** **Nobody enters a score percent.** Managers and admins enter the raw result in the app; the app calculates achievement % and status. This replaces PRD FR-10, FR-11 and FR-13.
- **[Decision]** KPIs are defined in the app. Managers maintain their own department, and admins maintain every department.
- **[Decision]** Course content is links (YouTube, Drive, PDF URL). Employees click "Mark as viewed". Only submission files are uploaded in the app.
- **[Decision]** Removing someone = `status INACTIVE` in the app. History is kept.
- **[Decision]** Only scores below the KPI threshold (CRITICAL) auto-assign training; all mapped courses are assigned, no cap; overload warning at > 5 active.
- **[Decision]** Timezone `Asia/Kolkata` (configurable). Sheet sync no longer applies.
- **[Decision]** Assessment unlocks after all content items are marked viewed.

## Open items

All design questions are decided (see `docs/DECISIONS.md` and `docs/edge-cases.md`). What remains are tasks outside the docs:

1. Keep departments, users, KPIs, courses, and results in the app.
2. Set up staging, backups, monitoring and the release calendar (`docs/RELEASE_MANAGEMENT.md` section 12). Recovery uses database backups.
