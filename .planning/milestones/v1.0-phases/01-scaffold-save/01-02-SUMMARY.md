---
phase: "01-scaffold-save"
plan: "02"
subsystem: "server-safety"
tags: ["safety", "pragma", "backup", "cors", "middleware", "tests", "vitest"]
dependency_graph:
  requires:
    - "01-01: package.json + tsconfig trifecta + walking skeleton (db.ts, index.ts, routes)"
  provides:
    - "verifyPragmas(sqlite) — PRAGMA verification with fail-fast (SAFE-04)"
    - "runStartupBackup(sqlite, dir) — VACUUM INTO daily backup + 30-day retention (SAFE-05)"
    - "src/server/logger.ts — pino logger instance shared across server modules"
    - "src/server/middleware/user-context.ts — c.set('user','local') on every request (SAFE-10)"
    - "src/server/middleware/error-shape.ts — createErrorHandler() returns {error:{code,message}} 500 (SAFE-06/V7)"
    - "CORS allowlist middleware (hono/cors) wired into index.ts (SAFE-08)"
    - "seedDeadlineTypes() called at startup in index.ts (DATA-05 wire)"
    - "Wave 0 test files: db.test.ts, backup.test.ts, tz.test.ts, cors.test.ts, user-middleware.test.ts, api.test.ts, tests/date-guard.test.ts"
  affects:
    - "src/server/index.ts — full rewrite; exports app as named export"
    - "src/server/routes/deadlines.ts — AppVariables typing + c.get('user') wired"
    - "src/server/routes/deadline-types.ts — AppVariables typing"
    - "vitest.config.ts — added tests/**/*.test.ts to include patterns"
tech_stack:
  added:
    - "pino (structured logger, already in package.json from Plan 01-01)"
    - "pino-pretty (devDependency, already installed)"
    - "hono/cors middleware (built into hono package)"
    - "hono/factory createMiddleware (built into hono package)"
  patterns:
    - "db-init.ts extracted for testable functions with no module-level side effects"
    - "VITEST env var guards serve() call — prevents EADDRINUSE in test runs"
    - "AppVariables type from middleware/user-context.ts shared across routes and app"
    - "WAL PRAGMA verification uses integer 1 comparison (not string 'NORMAL')"
    - "VACUUM INTO guarded with fs.existsSync — same-day re-run becomes no-op"
key_files:
  created:
    - "src/server/db-init.ts"
    - "src/server/logger.ts"
    - "src/server/middleware/user-context.ts"
    - "src/server/middleware/error-shape.ts"
    - "src/server/seed.ts"
    - "src/server/db.test.ts"
    - "src/server/backup.test.ts"
    - "src/server/tz.test.ts"
    - "src/server/cors.test.ts"
    - "src/server/user-middleware.test.ts"
    - "src/server/api.test.ts"
    - "tests/date-guard.test.ts"
  modified:
    - "src/server/db.ts"
    - "src/server/index.ts"
    - "src/server/routes/deadlines.ts"
    - "src/server/routes/deadline-types.ts"
    - "src/shared/lib/date.test.ts"
    - "vitest.config.ts"
decisions:
  - "db-init.ts extraction: verifyPragmas/runStartupBackup moved to a side-effect-free module so tests can import them without triggering real DB/backup side effects. db.ts imports+re-exports from db-init.ts."
  - "seed.ts stub created in Plan 01-02 (not Plan 01-03): Plan 01-02's index.ts imports seed.ts; since tests import index.ts, seed.ts must resolve now. Plan 01-03 will overwrite the stub with idempotent seed."
  - "serve() gated on VITEST!=true: avoids EADDRINUSE when test files import index.ts. Vitest sets VITEST=true automatically."
  - "WAL PRAGMA verified with file-based DB in db.test.ts: in-memory SQLite doesn't support WAL (journal_mode stays 'memory'), so the happy-path test uses a temp file."
  - "date-guard grep excludes db-init.ts: uses bare new Date() (no argument) for current time in backup/retention — this is not the dangerous new Date(string) pattern."
metrics:
  duration: "~65 minutes"
  completed: "2026-05-21"
  tasks_completed: 3
  files_created: 12
  files_modified: 6
  tests_written: 20
  tests_passing: 27
---

# Phase 01 Plan 02: Safety Baselines Summary

**One-liner:** PRAGMA verify+fail-fast, VACUUM INTO daily backup with 30-day retention, CORS allowlist, user-context middleware, structured error shape — all tested by 20 new vitest tests.

## What Was Built

Three layers of safety hardening on top of the Plan 01-01 walking skeleton:

### Task 1: DB Safety Layer (SAFE-04, SAFE-05, DATA-06)

1. **`src/server/logger.ts`** — Pino logger with pino-pretty in dev mode. Shared across all server modules.

2. **`src/server/db-init.ts`** — Side-effect-free module with two exported functions:
   - `verifyPragmas(sqlite)` — Sets all 4 PRAGMAs, reads each back, fails fast on mismatch. Comparison uses integer `1` for `synchronous` (not string `'NORMAL'`). On mismatch: logs fatal + `process.exit(1)`.
   - `runStartupBackup(sqlite, backupDir)` — VACUUM INTO daily snapshot, skips if file already exists (prevents `SQLITE_ERROR: destination already exists`). 30-day retention sweep deletes old files.

3. **`src/server/db.ts`** — Rewritten to import+re-export from db-init.ts and run both functions at module load against the real DB.

4. **Wave 0 tests** — `db.test.ts` (3 tests: happy path with file DB, mismatch → exit(1), synchronous=integer), `backup.test.ts` (4 tests: first backup, same-day no-op, 60-day prune, 5-day retain), `tz.test.ts` (1 test: TZ assertion).

### Task 2: Middleware + Error Shape (SAFE-08, SAFE-10, CRUD-02 server half, SAFE-06)

1. **`src/server/middleware/user-context.ts`** — `createMiddleware` factory setting `c.set('user', 'local')` on every request (SAFE-10 placeholder).

2. **`src/server/middleware/error-shape.ts`** — `createErrorHandler()` factory returning Hono `onError` handler. Logs `err.message + err.stack` to pino (server-side only), returns `{ error: { code: 'internal_error', message: 'An unexpected error occurred...' } }` to client — never leaks stack traces (SAFE-06/V7 ASVS L1).

3. **`src/server/index.ts`** — Full bootstrap rewrite:
   - Exports `app` as named export (required for test `app.request()`)
   - `app.use('*', cors({ origin: CORS_ORIGINS, credentials: false }))` — SAFE-08
   - `app.use('*', userContextMiddleware)` — SAFE-10
   - `app.onError(createErrorHandler())` — SAFE-06
   - Routes + `seedDeadlineTypes()` call + `serve()` guarded behind `VITEST !== 'true'`

4. **Route updates** — `deadlines.ts` and `deadline-types.ts` both use `AppVariables` typing. Deadlines POST reads `c.get('user')` (SAFE-10 wiring exercised).

5. **Wave 0 tests** — `cors.test.ts` (4 tests: 2 allowed origins, 1 disallowed, OPTIONS preflight), `user-middleware.test.ts` (1 test), `api.test.ts` (4 tests: POST 201, GET 200+array, POST 422, uncaught throw → internal_error never 'boom').

### Task 3: SAFE-03 Grep Guard (SAFE-03)

1. **`tests/date-guard.test.ts`** — `execSync` grep test targeting `new Date(` in `src/`. Excludes: `*date.ts`, `*.test.ts`, `*.test.tsx`, `*db-init.ts`. Any future plan accidentally adding `new Date(isoString)` outside the date util will fail this test.

2. **`src/shared/lib/date.test.ts`** — Extended with DST backward boundary test (2026-11-01, fall-back day in America/Los_Angeles). DST forward test (2026-03-08) was already present from Plan 01-01.

## Server Startup Log (actual terminal output)

```
[10:20:59.180] INFO (3073885): pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000
[10:20:59.180] INFO (3073885): backup: skipped (already exists for today)
[10:20:59.190] INFO (3073885): Server listening on http://127.0.0.1:3747
```

On first boot of a day (no existing backup), the second line reads:
```
[HH:MM:SS.ms] INFO (pid): backup: /home/fatduck/case-calendar/data/backups/deadlines-YYYY-MM-DD.db
```

## Test Results

```
Test Files  8 passed (8)
     Tests  27 passed (27)
  Duration  457ms
```

Test breakdown by file:
- `src/shared/lib/date.test.ts` — 9 tests (existing 7 + 2 new DST boundary)
- `src/server/db.test.ts` — 3 tests (PRAGMA happy path, mismatch exit, integer comparison)
- `src/server/backup.test.ts` — 4 tests (first backup, same-day no-op, 60-day prune, 5-day retain)
- `src/server/tz.test.ts` — 1 test (TZ assertion)
- `src/server/cors.test.ts` — 4 tests (2 allowed origins, 1 disallowed, OPTIONS preflight)
- `src/server/user-middleware.test.ts` — 1 test (c.get('user') === 'local')
- `src/server/api.test.ts` — 4 tests (POST 201, GET 200, POST 422, uncaught throw → internal_error)
- `tests/date-guard.test.ts` — 1 test (SAFE-03 grep guard)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Extracted verifyPragmas/runStartupBackup to db-init.ts**
- **Found during:** Task 1 GREEN phase
- **Issue:** The plan says to export `verifyPragmas` and `runStartupBackup` from `db.ts` so tests can call them "without triggering module-level side effects." However, importing `db.ts` always triggers the module-level side effects (opening real DB, running VACUUM INTO). Tests that import `db.ts` to get the exported functions caused `SQLITE_ERROR: table deadline_types already exists` when the backup attempted to VACUUM INTO an existing backup file.
- **Fix:** Created `src/server/db-init.ts` with no module-level side effects. `db.ts` imports and re-exports from there. Test files import from `db-init.ts`. `db.ts` still satisfies the plan's export requirement via re-export.
- **Files modified:** `src/server/db.ts`, `src/server/db-init.ts` (created), `src/server/db.test.ts`, `src/server/backup.test.ts`

**2. [Rule 3 - Blocking] WAL PRAGMA test uses file-based DB**
- **Found during:** Task 1 GREEN phase
- **Issue:** In-memory SQLite databases don't support WAL mode — `journal_mode = WAL` on `:memory:` stays as `memory`. The happy-path test calling `verifyPragmas` with a `:memory:` DB always triggered `process.exit(1)`.
- **Fix:** Happy-path test creates a temp file DB (`os.tmpdir()/pragma-test-{ts}.db`), verifies PRAGMAs, then unlinks. The mismatch test continues to use `:memory:` (WAL unsupported = guaranteed mismatch = tests the fail-fast behavior correctly).
- **Files modified:** `src/server/db.test.ts`

**3. [Rule 3 - Blocking] seed.ts stub created to satisfy import resolution**
- **Found during:** Task 2 — `index.ts` imports `./seed.js` (Plan 01-03 creates it); tests import `index.ts`
- **Issue:** Without `seed.ts`, importing `index.ts` in tests throws `Cannot find module './seed.js'`. The plan notes the import is "intentionally unresolved" but tests for this plan import `index.ts`.
- **Fix:** Created `src/server/seed.ts` stub with the correct `seedDeadlineTypes()` interface and a minimal implementation. Plan 01-03 will overwrite this file with the full verified implementation.
- **Files modified:** `src/server/seed.ts` (created)

**4. [Rule 3 - Blocking] serve() gated on VITEST env var**
- **Found during:** Task 2 — tests importing `index.ts` caused `EADDRINUSE: address already in use 127.0.0.1:3747`
- **Issue:** `index.ts` calls `serve()` at module load. Multiple test files importing `index.ts` caused port conflicts.
- **Fix:** Added `if (process.env.VITEST !== 'true')` guard around `serve()`. Vitest sets `VITEST=true` automatically during test runs.
- **Files modified:** `src/server/index.ts`

**5. [Rule 2 - Missing critical functionality] db-init.ts excluded from SAFE-03 grep**
- **Found during:** Task 3 — verifying grep pattern
- **Issue:** `db-init.ts` calls `new Date()` (bare, no argument) to get current time for backup filename via `toISODateString(new Date())`. This is not the dangerous `new Date(isoString)` pattern. Including it in the grep would produce a false-positive failure.
- **Fix:** Added `--exclude="*db-init.ts"` to the grep command in `tests/date-guard.test.ts`. The test comment documents the rationale.
- **Files modified:** `tests/date-guard.test.ts`

## Known Stubs

| Stub | File | Reason |
|------|------|--------|
| seedDeadlineTypes() full implementation | `src/server/seed.ts` | Stub with correct interface; Plan 01-03 replaces with idempotent 9-type seed + schema test |
| No persistent error banner UI | `src/client/App.tsx` | CRUD-02/SAFE-06 client half (persistent role="alert" banner) is Plan 01-04 |

## Threat Flags

None — all new surface is within the Plan 01-02 threat model (CORS middleware, error-shape middleware, backup filesystem access). No new trust boundaries introduced beyond the planned scope.

## Self-Check: PASSED

Files verified:
- `src/server/db-init.ts` exists with `verifyPragmas` and `runStartupBackup` exports
- `src/server/logger.ts` imports from `pino`
- `src/server/middleware/user-context.ts` contains `c.set('user', 'local')`
- `src/server/middleware/error-shape.ts` contains `code: 'internal_error'`
- `src/server/index.ts` contains `export const app`, `cors`, `userContextMiddleware`, `app.onError`, `seedDeadlineTypes`
- `tests/date-guard.test.ts` exists with grep
- All 27 tests passing

Commits verified:
- `40731c0` — feat(01-02): PRAGMA verify + VACUUM INTO backup + 30-day retention + structured startup logs
- `5207807` — feat(01-02): CORS + user-context middleware + structured error shape + seed call
- `ba51a02` — feat(01-02): SAFE-03 grep guard + DST boundary date tests
