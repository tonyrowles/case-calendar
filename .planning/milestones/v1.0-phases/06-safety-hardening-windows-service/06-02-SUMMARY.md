---
phase: 06-safety-hardening-windows-service
plan: 02
subsystem: build-pipeline, serve-static, safety-tests
tags: [phase-6, safety, wave-1, OPS-02, SAFE-07, SAFE-09, build, serve-static]

# Dependency graph
requires:
  - phase: 06-01
    provides: Wave 0 RED stubs for build-output, serve-static, SAFE-07, SAFE-09
provides:
  - package.json: build (split client+server), build:client, build:server, start (NODE_ENV=production), preview scripts
  - vite.config.ts: build.outDir = 'dist/client', emptyOutDir: true
  - tsconfig.server.json: excludes *.test.ts files from server compilation
  - src/server/index.ts: serveStatic + SPA notFound handler in production mode
  - tests/build-output.test.ts: OPS-02 build artifact assertions (gated by INCLUDE_BUILD_TEST=1)
  - tests/serve-static.test.ts: OPS-02 serveStatic + SPA fallback assertions
  - tests/safe-07-bind-loopback.test.ts: SAFE-07 loopback bind proof
  - tests/safe-09-no-external-network.test.ts: SAFE-09 external hostname grep guard
affects: [06-03-PLAN, 06-04-PLAN]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Cache-Control header set via middleware BEFORE serveStatic (not in onFound callback which runs after c.body())"
    - "serve() listeningListener callback used to get bound address (address() returns null synchronously)"
    - "Dynamic import in beforeAll after NODE_ENV=production — each vitest worker has fresh module cache"
    - "tsconfig.server.json excludes *.test.ts to prevent test files from blocking tsc compilation"

key-files:
  created: []
  modified:
    - package.json
    - vite.config.ts
    - tsconfig.server.json
    - src/server/index.ts
    - tests/build-output.test.ts
    - tests/serve-static.test.ts
    - tests/safe-07-bind-loopback.test.ts
    - tests/safe-09-no-external-network.test.ts

key-decisions:
  - "Actual server build output path is dist/server/src/server/index.js (not dist/server/index.js) due to tsc rootDir inference from multi-root include; start script updated to reflect actual path"
  - "Cache-Control set via middleware before serveStatic rather than onFound (onFound runs after c.body() finalizes Response)"
  - "serve() loopback test uses listeningListener callback (not address() synchronously) because server.listen() is async"
  - "No new npm dependencies added"

requirements-completed: [OPS-02]

# Metrics
duration: 25min
completed: 2026-05-23
---

# Phase 6 Plan 02: Build Scripts + serveStatic + SAFE-07 + SAFE-09 Summary

**Split build pipeline, Hono production SPA serving with correct cache headers, and four Wave 0 RED stubs turned GREEN — 338 tests passing (up from 333)**

## Performance

- **Duration:** 25 min
- **Started:** 2026-05-23T19:59:00Z
- **Completed:** 2026-05-23T20:30:00Z
- **Tasks:** 3
- **Files modified:** 8

## Accomplishments

- Split `npm run build` into `build:client` (vite build) and `build:server` (tsc) running concurrently
- Added `NODE_ENV=production` to `npm run start`, added `npm run preview` convenience script
- Configured `vite.config.ts` with `build.outDir: 'dist/client'` to isolate client/server build trees
- Added production block to `src/server/index.ts` that mounts serveStatic + SPA fallback notFound after /api routes
- Turned 4 Wave 0 RED stubs GREEN; 1 remaining stub (safe-checklist) is Plan 04 territory

## Task Commits

1. **Task 1: Split build scripts, retarget Vite to dist/client, build-output test** - `b7e9ae3` (feat)
2. **Task 2: Mount serveStatic + SPA notFound, implement serve-static test** - `2a7daac` (feat)
3. **Task 3: SAFE-07 loopback bind + SAFE-09 external-network grep tests** - `5933beb` (test)

## Script Changes (package.json)

```json
"build": "concurrently \"npm:build:client\" \"npm:build:server\"",
"build:client": "vite build",
"build:server": "tsc -p tsconfig.server.json",
"start": "cross-env TZ=America/Los_Angeles NODE_ENV=production node dist/server/src/server/index.js",
"preview": "npm run build && npm run start"
```

All existing scripts (`dev`, `dev:server`, `dev:client`, `test`, `test:watch`, `db:push`, `db:studio`) preserved unchanged.

## vite.config.ts Change

```ts
build: {
  outDir: 'dist/client',
  emptyOutDir: true,
}
```

## src/server/index.ts Production Block

```ts
const isProduction = process.env.NODE_ENV === 'production'
let INDEX_HTML: string | null = null
if (isProduction) {
  // ... read index.html once at startup ...
  app.use('/assets/*', async (c, next) => {
    c.header('Cache-Control', 'public, max-age=31536000, immutable')
    return next()
  })
  app.use('/assets/*', serveStatic({ root: './dist/client' }))
  app.use('/*', async (c, next) => {
    const p = c.req.path
    if (p.endsWith('.html') || p === '/') c.header('Cache-Control', 'no-cache')
    else c.header('Cache-Control', 'public, max-age=86400')
    return next()
  })
  app.use('/*', serveStatic({ root: './dist/client' }))
  app.notFound((c) => {
    const p = c.req.path
    if (p.startsWith('/api/') || p.startsWith('/assets/')) {
      return c.json({ error: { code: 'not_found', message: 'Not found' } }, 404)
    }
    return c.html(INDEX_HTML!, 200, { 'Cache-Control': 'no-cache' })
  })
}
```

## Verification Output

```
Test Files  1 failed | 53 passed | 1 skipped (55)
      Tests  1 failed | 338 passed | 1 skipped (340)
```

- 338 passing (up from 333 baseline)
- 1 failing: safe-checklist.test.ts (Plan 04 wave, intentional RED)
- 1 skipped: build-output.test.ts (skips unless INCLUDE_BUILD_TEST=1)

Build artifacts confirmed:
- `dist/client/index.html` ✓
- `dist/client/assets/index-<hash>.js` ✓
- `dist/server/src/server/index.js` ✓

No new npm dependencies added. `git diff package.json` shows only scripts changes, no additions to `dependencies` or `devDependencies`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] tsconfig.server.json missing exclude for test files**
- **Found during:** Task 1 (build:server via `tsc -p tsconfig.server.json`)
- **Issue:** `src/shared/lib/filters.test.ts` was included in server compilation via `src/shared/**/*` glob; it referenced `Filters` without `showCompleted: boolean` field (added in a later plan) causing TS2741 errors
- **Fix:** Added `"exclude": ["node_modules", "dist", "**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"]` to tsconfig.server.json
- **Files modified:** `tsconfig.server.json`
- **Commit:** b7e9ae3

**2. [Rule 1 - Bug] Actual server compiled path is dist/server/src/server/index.js not dist/server/index.js**
- **Found during:** Task 1 (artifact verification)
- **Issue:** Plan assumed `outDir: "./dist/server"` would produce `dist/server/index.js` but tsc preserves directory structure relative to the common root (no `rootDir` set), outputting to `dist/server/src/server/index.js`
- **Fix:** Updated `start` script path to `node dist/server/src/server/index.js` and `build-output.test.ts` assertion to match actual path
- **Files modified:** `package.json`, `tests/build-output.test.ts`
- **Commit:** b7e9ae3

**3. [Rule 1 - Bug] serveStatic onFound callback runs after c.body() — Cache-Control header has no effect**
- **Found during:** Task 2 (serve-static test: cache-control assertion returned null)
- **Issue:** `@hono/node-server` v2.0.3 serveStatic calls `onFound(path, c)` after `result = c.body(...)` — the Response is already finalized, so subsequent `c.header()` calls don't modify it
- **Fix:** Set Cache-Control header in a Hono middleware mounted BEFORE serveStatic (not in onFound)
- **Files modified:** `src/server/index.ts`
- **Commit:** 2a7daac

**4. [Rule 1 - Bug] serve() address() returns null before OS bind completes**
- **Found during:** Task 3 (SAFE-07 test: addr was null)
- **Issue:** `serve()` in `@hono/node-server` calls `server.listen()` asynchronously; calling `server.address()` immediately returns null because the bind hasn't completed
- **Fix:** Wrapped `serve()` call in a Promise resolved by the `listeningListener` callback, which receives the bound address after the OS bind completes
- **Files modified:** `tests/safe-07-bind-loopback.test.ts`
- **Commit:** 5933beb

## Known Stubs

None — all four Wave 1 stubs are fully implemented and GREEN.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundary crossings introduced. All changes are within the established loopback-only (127.0.0.1) perimeter.

## Self-Check: PASSED

- package.json build/build:client/build:server/start/preview scripts: FOUND
- vite.config.ts build.outDir=dist/client: FOUND
- tsconfig.server.json exclude test files: FOUND
- src/server/index.ts isProduction block with serveStatic: FOUND
- tests/build-output.test.ts: FOUND
- tests/serve-static.test.ts: FOUND
- tests/safe-07-bind-loopback.test.ts: FOUND
- tests/safe-09-no-external-network.test.ts: FOUND
- Commit b7e9ae3: FOUND
- Commit 2a7daac: FOUND
- Commit 5933beb: FOUND

---
*Phase: 06-safety-hardening-windows-service*
*Completed: 2026-05-23*
