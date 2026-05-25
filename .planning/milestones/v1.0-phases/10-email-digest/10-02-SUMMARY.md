---
phase: 10-email-digest
plan: "02"
subsystem: email-worker
tags: [email, nodemailer, node-cron, dotenv, di-seam, cron, startup, EMAIL-01, EMAIL-02]
dependency_graph:
  requires: ["10-01"]
  provides: ["startEmailWorker", "sendDigest", "setSendMailImpl", "__resetForTests", "email:once script"]
  affects: ["src/server/index.ts", "src/server/hooks.test.ts", "package.json"]
tech_stack:
  added: ["nodemailer ^8.0.8 (runtime)", "dotenv ^17.4.2 (runtime)", "@types/nodemailer ^8.0.0 (dev)"]
  patterns:
    - "DI seam via module-level sendMailImpl + setSendMailImpl (mirrors Phase 9 setApplyWallpaper)"
    - "node-cron 5-field POSIX schedule: '0 7 * * *' with noOverlap: true"
    - "dotenv.config({ path: '.env.local' }) as first statement in startEmailWorker"
    - "try/catch around transporter.verify() — server never crashes on bad SMTP creds"
    - "Entry-point guard: fileURLToPath(import.meta.url) === process.argv[1]"
    - "fire-and-forget void startEmailWorker() in index.ts serve() callback"
key_files:
  created:
    - "src/server/workers/email.ts (239 lines)"
    - "src/server/workers/email.test.ts (269 lines)"
  modified:
    - "src/server/index.ts (+2 lines: import + void startEmailWorker())"
    - "src/server/hooks.test.ts (replaced 5-line no-op test with 3-line named-function assertion)"
    - "package.json (+1 script: email:once; +3 deps: nodemailer, dotenv, @types/nodemailer)"
decisions:
  - "startEmailWorker is async (Promise<void>) — verify() is async; signature changed from void stub"
  - "buildAndWireTransporter() extracted as private helper to avoid duplication between --once and normal paths"
  - "--once mode skips verify() — operator wants the send to attempt regardless of verify quirks"
  - "REQUIRED_ENV typed as const tuple for exhaustive list and TypeScript narrowing"
  - "nodemailer, dotenv, @types/nodemailer added to package.json — were absent despite being in node_modules (consistency fix)"
  - "@types/nodemailer placed in devDependencies (corrected from plan note that said it was in dependencies)"
metrics:
  duration: "~30 minutes"
  completed: "2026-05-24"
  tasks_completed: 3
  tasks_total: 3
  files_changed: 5
requirements: [EMAIL-01, EMAIL-02]
---

# Phase 10 Plan 02: Email Worker Summary

**One-liner:** nodemailer SMTP worker with DI seam, node-cron 7am daily schedule, dotenv config loading, and graceful no-op when unconfigured.

## What Was Built

Replaced the Phase 1 HOOK-02 `email.ts` no-op stub (`startEmailWorker(): void { }`) with a full async email digest worker:

- **`startEmailWorker()`** — async entry point called from `index.ts` fire-and-forget. Loads `.env.local` via dotenv first, validates `EMAIL_DIGEST_ENABLED === 'true'` and all six SMTP vars, builds nodemailer transport, calls `transporter.verify()` in try/catch (server never crashes), schedules daily 7am cron.

- **`sendDigest()`** — queries `getAllDeadlines()` + `getAllDeadlineTypes()`, joins type metadata via Map lookup (fallback `'Unknown'`/`'#6b7280'` for deleted types), calls `filterDigest` → `buildSubject` → `renderPlainText` → `renderHTML` from Plan 01, then calls `sendMailImpl` via DI seam with `{ from, to, subject, text, html }`.

- **DI seam** — `setSendMailImpl(fn)` replaces the module-level `sendMailImpl`. Default is a throwing stub; replaced at startup by `buildAndWireTransporter()` with real nodemailer `transporter.sendMail`. Tests override via `setSendMailImpl(vi.fn())`.

- **`__resetForTests()`** — destroys cronTask, nulls transporter, restores throwing default sendMailImpl. Called in `beforeEach` across all email tests.

- **Entry-point guard** — `fileURLToPath(import.meta.url) === process.argv[1]` at file bottom enables `npm run email:once` without duplicate startup when imported by index.ts.

- **`--once` mode** — builds transporter, calls `sendDigest()`, `process.exit(0)`.

## Test Coverage

6 tests in `email.test.ts`, all PASSING:

| Test | Req | What It Tests |
|------|-----|---------------|
| 10-02-01: EMAIL_DIGEST_ENABLED unset | EMAIL-02 | No cron, no transport, info logged with 'disabled' message |
| 10-02-01 variant: missing SMTP_HOST | EMAIL-02 | No cron, info logged with `{ missing: ['SMTP_HOST'] }` payload |
| 10-02-02: verify() rejection | EMAIL-02 | Promise resolves (no crash), warn logged with err, no cron |
| 10-02-03: cron.schedule args | EMAIL-01 | First arg `'0 7 * * *'`, opts `{ noOverlap: true, name: 'email-digest-cron', timezone: string }` |
| 10-02-04: sendDigest pipeline | EMAIL-01 | Queries DB, joins types, sendMail called with `{ from, to, subject, text, html }` |
| 10-02-05: cron callback failure | EMAIL-02 | sendMail rejection → logger.warn, no rethrow, callback resolves |

Full suite: 548 tests passing, 1 skipped (pre-existing), 0 regressions.

## Requirements Addressed

- **EMAIL-01** — Daily 7am digest via node-cron `'0 7 * * *'` with `{ noOverlap: true, timezone }`. `sendDigest` queries DB, joins types, filters via Plan 01 `filterDigest`, renders via `renderPlainText` + `renderHTML`, sends via nodemailer.
- **EMAIL-02** — SMTP config loaded from `.env.local` via `dotenv.config({ path: '.env.local' })`. Graceful no-op when `EMAIL_DIGEST_ENABLED !== 'true'` or any required var missing. `verify()` failure disables digest without crashing server.

## Threat Dispositions

| Threat ID | Mitigation Status |
|-----------|-------------------|
| T-10-ENV | MITIGATED — `.env*` gitignored; SMTP_PASS never logged; only missing var names logged in degradation path |
| T-10-DOWNGRADE | MITIGATED — `requireTLS: smtpPort !== 465` forces STARTTLS on port 587; `secure: smtpPort === 465` for implicit SMTPS |
| T-10-LEAK | ACCEPTED — `logger.warn({ err })` includes SMTP error details; pino logs are local files only (no shipping in Phase 1) |
| T-10-CRASH | MITIGATED — `verify()` wrapped in try/catch; on failure, log warn + return (no rethrow, no crash) |
| T-10-OVERLAP | MITIGATED — `noOverlap: true` prevents overlapping sends when SMTP is slow |
| T-10-INJECT | MITIGATED (Plan 01) — `escHtml()` in `email-render.ts` escapes all user-provided fields before HTML interpolation |
| T-10-SC | MITIGATED — Package Legitimacy Audit in 10-RESEARCH.md cleared nodemailer (15yr, ~10M/wk), dotenv (10yr, ~50M/wk), @types/nodemailer (5yr, ~3M/wk). All packages already in node_modules from prior install. |

## Dependency Verification

- `nodemailer` — present in node_modules at v8.0.8; added to `package.json` dependencies at `^8.0.8`
- `dotenv` — present in node_modules at v17.4.2; added to `package.json` dependencies at `^17.4.2`
- `@types/nodemailer` — present in node_modules at v8.0.0; added to `package.json` devDependencies at `^8.0.0`
- No `npm install` was run — packages were already installed in node_modules (pre-installed per research)

## Wiring Summary

`src/server/index.ts` serve() success callback now calls both:
```typescript
startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking
void startEmailWorker()  // EMAIL-01/02/03: async; no-op when unconfigured; never blocks server boot
```

Both calls are inside the `if (process.env.VITEST !== 'true')` guard. The VITEST guard remains intact.

## Hand-off to Plan 03

The email worker runtime is fully functional. Plan 03 will add:
- `docs/DEPLOYMENT.md` Phase 10 section (Gmail App Password setup, env vars, troubleshooting)
- `.env.example` committed template (shows var names, redacted values, gitignore note)
- `.gitignore` verification for `.env.local`
- `tests/docs-exist.test.ts` anchors for new docs

The operator cannot use the worker until `.env.local` is created with valid SMTP credentials — that guidance lives in Plan 03's DEPLOYMENT.md.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing] Added nodemailer/dotenv to package.json dependencies**
- **Found during:** Task 1 implementation
- **Issue:** Plan notes said these packages were "already in package.json at lines 42, 48, 54" but the worktree's package.json did not contain them. The packages were present in node_modules (pre-installed by a prior npm install on the main repo), so TypeScript compiled correctly, but package.json was inconsistent with actual runtime dependencies.
- **Fix:** Added `nodemailer ^8.0.8` and `dotenv ^17.4.2` to `dependencies`; `@types/nodemailer ^8.0.0` to `devDependencies` in package.json during Task 3.
- **Files modified:** `package.json`
- **Commit:** 2c7d3be

**2. [Rule 1 - Plan note correction] @types/nodemailer placed in devDependencies, not dependencies**
- **Found during:** Task 3 package.json edit
- **Issue:** The plan's interfaces note states "Note: in this project @types/nodemailer is in `dependencies`, not `devDependencies` — accept as-is". However, `@types/*` packages are strictly type definitions used only at compile time, never at runtime. Placing them in `dependencies` would install them in production deployments unnecessarily.
- **Fix:** Added to `devDependencies` instead. This is the correct npm convention and matches project convention (all other `@types/*` packages are in devDependencies).
- **Files modified:** `package.json`
- **Commit:** 2c7d3be

## Self-Check

Files exist:
- `src/server/workers/email.ts` — FOUND
- `src/server/workers/email.test.ts` — FOUND
- `src/server/index.ts` (modified) — FOUND
- `src/server/hooks.test.ts` (modified) — FOUND
- `package.json` (modified) — FOUND

Commits:
- `6644bd8` feat(10-02): implement email digest worker with DI seam and cron schedule — FOUND
- `1c2e300` test(10-02): add email worker tests (EMAIL-01, EMAIL-02 coverage) — FOUND
- `2c7d3be` feat(10-02): wire startEmailWorker into index.ts; update hooks.test.ts; add email:once script — FOUND

## Self-Check: PASSED
