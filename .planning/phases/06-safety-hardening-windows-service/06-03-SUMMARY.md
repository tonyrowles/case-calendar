---
phase: 06-safety-hardening-windows-service
plan: 03
subsystem: cors, logger, safety-tests
tags: [phase-6, safety, wave-2, SAFE-08, OPS-02, cors, logger]

# Dependency graph
requires:
  - phase: 06-02
    provides: serveStatic production block in index.ts; dist/client fixture pattern
provides:
  - src/server/cors.ts: NODE_ENV-aware CORS_ORIGINS constant (SAFE-08 production branch)
  - src/server/cors.test.ts: 5 production-mode CORS allowlist assertions added
  - src/server/logger.ts: buildLoggerOptions(env) helper; NODE_ENV-aware pino transport
  - src/server/logger.test.ts: 6 assertions covering production and dev transport branches
affects: [06-04-PLAN]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "vi.resetModules() + dynamic re-import used to test module-level NODE_ENV branch (CORS_ORIGINS computed at load time)"
    - "buildLoggerOptions(env) helper pattern — pass synthetic env object instead of mutating process.env for unit tests"
    - "readonly string[] spread to string[] at call site to satisfy Hono cors() mutable type param"

key-files:
  created:
    - src/server/logger.test.ts
  modified:
    - src/server/cors.ts
    - src/server/cors.test.ts
    - src/server/logger.ts
    - src/server/index.ts

key-decisions:
  - "Test CORS_ORIGINS value directly (vi.resetModules + re-import) rather than spinning a prodApp — simpler, faster, no query-string cache-bust (Vitest rejects unknown query strings on local modules)"
  - "buildLoggerOptions(env) takes env as parameter — avoids process.env mutation in tests, enables pure unit test with synthetic env object"
  - "Spread CORS_ORIGINS at cors() call site in index.ts (readonly string[] → string[]) rather than widening the export type — preserves immutability guarantee in cors.ts"

requirements-completed: [OPS-02]

# Metrics
duration: 15min
completed: 2026-05-23
---

# Phase 6 Plan 03: NODE_ENV Switches — CORS + Logger Summary

**Production CORS allowlist tightened to single loopback origin; pino transport gated to JSON-only in production — 349 tests passing (up from 338)**

## Performance

- **Duration:** 15 min
- **Started:** 2026-05-23T20:10:00Z
- **Completed:** 2026-05-23T20:25:00Z
- **Tasks:** 2
- **Files modified:** 5 (4 modified + 1 created)

## Accomplishments

- `src/server/cors.ts` now exports `CORS_ORIGINS: readonly string[]` computed at module load: `['http://127.0.0.1:3747']` in production, the existing four-origin dev list otherwise
- `src/server/cors.test.ts` extended with a second describe block (`SAFE-08 (production)`) — 5 assertions verifying the tightened allowlist via `vi.resetModules()` + direct module re-import
- `src/server/logger.ts` refactored to export `buildLoggerOptions(env: NodeJS.ProcessEnv): LoggerOptions` — runtime `logger` is `pino(buildLoggerOptions(process.env))`; production transport is `undefined` (JSON stdout), dev/test uses `pino-pretty`
- `src/server/logger.test.ts` created with 6 unit tests using synthetic env objects (no `process.env` mutation needed)
- `src/server/index.ts` updated to spread `CORS_ORIGINS` to satisfy Hono's mutable `string[]` type parameter (Rule 1 fix)

## Task Commits

1. **Task 1: NODE_ENV-aware CORS allowlist + extended cors.test.ts** — `cf6a836` (feat)
2. **Task 2: buildLoggerOptions helper + logger.test.ts** — `3b2b42b` (feat)

## Final Source

### src/server/cors.ts

```ts
const PROD_ORIGINS = ['http://127.0.0.1:3747'] as const

const DEV_ORIGINS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:3747',
  'http://localhost:3747',
] as const

export const CORS_ORIGINS: readonly string[] =
  process.env.NODE_ENV === 'production' ? PROD_ORIGINS : DEV_ORIGINS
```

### src/server/logger.ts

```ts
import pino, { type LoggerOptions } from 'pino'

export function buildLoggerOptions(env: NodeJS.ProcessEnv): LoggerOptions {
  const isProd = env.NODE_ENV === 'production'
  return {
    level: env.LOG_LEVEL ?? 'info',
    transport: isProd ? undefined : { target: 'pino-pretty' },
  }
}

export const logger = pino(buildLoggerOptions(process.env))
```

## Test Count

| File | Before | After | New tests |
|------|--------|-------|-----------|
| src/server/cors.test.ts | 6 it() | 11 it() | +5 (production describe block) |
| src/server/logger.test.ts | (new) | 6 it() | +6 |
| **Total new** | | | **+11** |

## Verification Output

```
Test Files  1 failed | 54 passed | 1 skipped (56)
      Tests  1 failed | 349 passed | 1 skipped (351)
```

- 349 passing (up from 338 baseline)
- 1 failing: `tests/safe-checklist.test.ts` — intentional RED stub (Plan 04 territory, unchanged)
- 1 skipped: `tests/build-output.test.ts` (requires `INCLUDE_BUILD_TEST=1`)
- `tsc -p tsconfig.server.json --noEmit` passes (no type errors)

Manual verification (via tsx):

```
$ NODE_ENV=production node --import tsx/esm -e "import('./src/server/cors.ts').then(m => console.log(JSON.stringify(m.CORS_ORIGINS)))"
["http://127.0.0.1:3747"]

$ node --import tsx/esm -e "import('./src/server/cors.ts').then(m => console.log(JSON.stringify(m.CORS_ORIGINS)))"
["http://127.0.0.1:5173","http://localhost:5173","http://127.0.0.1:3747","http://localhost:3747"]
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] readonly string[] not assignable to Hono cors() origin param**
- **Found during:** Task 1 (`tsc -p tsconfig.server.json --noEmit`)
- **Issue:** `cors({ origin: CORS_ORIGINS })` failed with TS2322 because Hono's `cors()` expects mutable `string[]` not `readonly string[]`
- **Fix:** Spread `CORS_ORIGINS` at the call site in `index.ts`: `origin: [...CORS_ORIGINS]`
- **Files modified:** `src/server/index.ts`
- **Commit:** cf6a836

**2. [Rule 3 - Blocking] Vitest rejects query-string cache-bust on local module imports**
- **Found during:** Task 1 (first test run)
- **Issue:** Plan specified `import('./index.js?prod=${Date.now()}')` to cache-bust the module; Vitest's Vite transform rejects unknown query strings on local files ("Unknown variable dynamic import")
- **Fix:** Replaced full-app prodApp approach with direct `cors.ts` re-import via `vi.resetModules()` — tests `CORS_ORIGINS` value directly instead of HTTP responses. Equivalent verification, simpler and faster.
- **Files modified:** `src/server/cors.test.ts`
- **Commit:** cf6a836

## Consumers of CORS_ORIGINS and logger — No Changes Required

`src/server/index.ts` is the only importer of `CORS_ORIGINS`. The spread-to-mutable fix was the only change needed. All other import sites of `logger` use `import { logger } from './logger.js'` — the `logger` export is unchanged in shape and behavior.

## Known Stubs

None — both branches are fully implemented and tested.

## Threat Flags

None — no new network endpoints introduced. The CORS allowlist was tightened (security improvement). The pino transport change affects only log output format.

## Self-Check: PASSED

- src/server/cors.ts NODE_ENV branch: FOUND
- src/server/cors.test.ts production describe block (5 it()): FOUND
- src/server/logger.ts buildLoggerOptions helper: FOUND
- src/server/logger.test.ts (6 it()): FOUND
- src/server/index.ts spread fix: FOUND
- Commit cf6a836: FOUND
- Commit 3b2b42b: FOUND
- tsc --noEmit passes: VERIFIED
- 349 tests passing: VERIFIED

---
*Phase: 06-safety-hardening-windows-service*
*Completed: 2026-05-23*
