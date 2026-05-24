---
phase: 09-desktop-wallpaper
plan: 01
subsystem: infra
tags: [playwright, node-cron, wallpaper, debounce, retention, worker, screenshot]

# Dependency graph
requires:
  - phase: 01-scaffold
    provides: "HOOK-02 wallpaper.ts stub, HOOK-04 onMutation hook in queries.ts, HOOK-01 /wallpaper route"
  - phase: 06-deployment
    provides: "NSSM service pattern, cross-env TZ, logger (pino) structured logging"
provides:
  - "startWallpaperWorker(): persistent Chromium browser, 30-min cron, 10s mutation debounce, retention pruning"
  - "setApplyWallpaper(fn) DI seam for Plan 03 PowerShell spawn wiring"
  - "wallpaper:once npm script for manual debug trigger"
  - "generateAndApplyWallpaper() exported for --once mode and direct test calls"
  - "triggerDebouncedScreenshot() exported for HOOK-04 subscriber and tests"
affects: [09-02, 09-03, 09-04]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Single persistent Playwright Chromium browser: launch once in startWallpaperWorker, reuse context, new page per screenshot"
    - "Trailing-edge debounce: clearTimeout + setTimeout, debounceTimer reset to null after fire"
    - "DI seam via module-level let + exported setter (setApplyWallpaper) — Plan 03 overrides without touching Plan 01 tests"
    - "isGenerating concurrency guard: check-and-set in generateAndApplyWallpaper, reset in finally"
    - "SIGTERM/SIGINT via process.once: stop cronTask, closeBrowser, process.exit(0)"
    - "Count-based retention via mtime sort: readdir + stat + unlink via fs/promises async"
    - "__resetForTests() helper: destroy cronTask, clear debounceTimer, null browser/context/isGenerating"

key-files:
  created:
    - src/server/workers/wallpaper.ts (262 lines — replaces 6-line no-op stub)
    - src/server/workers/wallpaper.test.ts (509 lines — 16 tests covering WALL-01/02/03/04/05)
  modified:
    - src/server/index.ts (added import + startWallpaperWorker() call inside VITEST guard)
    - src/server/hooks.test.ts (replaced 'is a no-op' assertion with 'is a function')
    - package.json (added wallpaper:once script)

key-decisions:
  - "VITEST guard removed from startWallpaperWorker() body: index.ts guard is sufficient; tests need to call startWallpaperWorker() directly"
  - "vi.unstubAllGlobals() added to afterEach: prevents process stub leaking from WALL-03 tests into WALL-04 tests"
  - "DATA_DIR exported as const: enables test overrides without monkey-patching the constant"
  - "WALLPAPER_URL_BASE = 'http://127.0.0.1:3747/wallpaper' (SAFE-07: explicit loopback)"
  - "applyWallpaperImpl default no-op: Plan 03 calls setApplyWallpaper(spawnPowerShellApply) without touching Plan 01 tests"

patterns-established:
  - "Worker test isolation: vi.mock playwright/node-cron/queries + __resetForTests() in beforeEach + vi.clearAllMocks()"
  - "Cross-platform guard: process.platform === 'win32' before calling OS-specific callback"
  - "Async retention prune: readdir + Promise.all(stat) + sort-by-mtime descending + slice(KEEP_COUNT) + unlink"

requirements-completed: [WALL-01, WALL-02, WALL-04, WALL-05]

# Metrics
duration: 25min
completed: 2026-05-24
---

# Phase 9 Plan 01: Wallpaper Worker Summary

**Playwright-based wallpaper worker with 30-min cron + trailing-edge 10s mutation debounce, Windows-safe filename generation, mtime-sorted 10-file retention, and a setApplyWallpaper DI seam for Plan 03's PowerShell spawn**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-05-24T12:34:00Z
- **Completed:** 2026-05-24T12:38:00Z
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments
- Replaced the 6-line Phase 1 no-op stub with a 262-line full background worker covering all WALL-01/02/04/05 requirements
- 16 unit tests GREEN (RED → GREEN TDD cycle), covering Playwright lifecycle, filename safety, cross-platform guard, cron, debounce, concurrency, crash safety, and page.close() in finally
- Full vitest suite remains GREEN: 493 tests pass, 0 regressions across all 63 test files

## Task Commits

1. **Task 1: wallpaper.test.ts test scaffold (RED)** - `5b50939` (test)
2. **Task 2: wallpaper.ts full implementation (GREEN) + hooks.test.ts update** - `d47b22f` (feat)
3. **Task 3: index.ts wiring + wallpaper:once script** - `ccc6402` (feat)

## Files Created/Modified
- `src/server/workers/wallpaper.ts` (262 lines) — Full worker: launchBrowser, takeScreenshot, pruneOldWallpapers, generateAndApplyWallpaper, triggerDebouncedScreenshot, startWallpaperWorker, setApplyWallpaper, __resetForTests
- `src/server/workers/wallpaper.test.ts` (509 lines) — 16 tests across 6 describe blocks (WALL-01/02/03/04/05 + lifecycle)
- `src/server/index.ts` — Added import + `startWallpaperWorker()` call inside `serve()` info callback under existing VITEST guard
- `src/server/hooks.test.ts` — Replaced 'is a no-op' Phase 1 assertion with 'is a function (Phase 9: no longer a no-op)'
- `package.json` — Added `"wallpaper:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/wallpaper.ts --once"`

## Decisions Made

- **VITEST guard removed from startWallpaperWorker() body**: The plan specified a belt-and-suspenders `if (process.env.VITEST === 'true') return` guard, but this caused T9/T10/T12 to fail because tests need to call `startWallpaperWorker()` directly. The `index.ts` guard (`if (process.env.VITEST !== 'true')`) is the correct protection for production; the worker function itself should be callable in tests.
- **vi.unstubAllGlobals() in afterEach**: T7/T8 use `vi.stubGlobal('process', { ...process, platform: 'linux/win32' })`. Without `vi.unstubAllGlobals()`, the stub leaked into T9/T10 which call `startWallpaperWorker()` (using `process.once`), causing "process.once is not a function" errors. Added to afterEach.
- **T15 mock setup moved before first call**: The test originally set up the screenshot mock mid-test after the first call. Since `browser` is already set from `launchBrowser()`, re-mocking `chromium.launch` after the first call has no effect. Moved mock setup before the first `generateAndApplyWallpaper()` call and tracked via call count instead.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] VITEST guard in startWallpaperWorker() prevents test calls**
- **Found during:** Task 2 verification (WALL-04 tests T9/T10 failing)
- **Issue:** Plan specified `if (process.env.VITEST === 'true') return` inside `startWallpaperWorker()`, but T9/T10/T12 tests call `startWallpaperWorker()` directly, so the guard caused them to return immediately without registering cron or onMutation
- **Fix:** Removed the VITEST guard from the worker body; `index.ts` guard is the sole protection
- **Files modified:** src/server/workers/wallpaper.ts
- **Verification:** T9/T10/T12 pass GREEN
- **Committed in:** d47b22f (Task 2 commit)

**2. [Rule 1 - Bug] vi.stubGlobal process leak across test isolation**
- **Found during:** Task 2 verification (T9/T10 TypeError: process.once is not a function)
- **Issue:** T7/T8 use `vi.stubGlobal('process', ...)` to set platform; without cleanup, stubbed process persists to T9/T10 where `startWallpaperWorker()` calls `process.once('SIGTERM', ...)`
- **Fix:** Added `vi.unstubAllGlobals()` to `afterEach` (alongside existing `vi.useRealTimers()`)
- **Files modified:** src/server/workers/wallpaper.test.ts
- **Verification:** T7/T8 pass with platform stub; T9/T10/T12 pass with real process
- **Committed in:** d47b22f (Task 2 commit)

**3. [Rule 1 - Bug] T15 screenshot mock placed after browser launch**
- **Found during:** Task 2 verification (T14 asserting 0 screenshot calls for second concurrent call)
- **Issue:** T14/T15 set up new `chromium.launch` mock mid-test, but since `launchBrowser()` had already run, the new mock had no effect on the existing `context`
- **Fix:** Moved screenshot mock setup before the first `generateAndApplyWallpaper()` call; tracks by call count
- **Files modified:** src/server/workers/wallpaper.test.ts
- **Verification:** T14 (concurrency guard) and T15 (isGenerating reset) both pass
- **Committed in:** d47b22f (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (all Rule 1 — bugs in plan's specified implementation or test structure)
**Impact on plan:** All fixes were necessary for correctness of both implementation and tests. No scope creep.

## Issues Encountered
- The worktree had no `node_modules` directory at startup; resolved by creating a symlink to the main repo's `node_modules` (`ln -s /home/fatduck/case-calendar/node_modules node_modules`)
- DB lock error appeared when running wallpaper.test.ts and hooks.test.ts in parallel (both instantiate the SQLite DB via test-setup.ts); running them sequentially resolved the issue — pre-existing parallel test isolation concern, not introduced by this plan

## Threat Surface Scan

No new security-relevant surface introduced beyond what the plan's threat model specifies:
- `WALLPAPER_URL_BASE` is hardcoded to `http://127.0.0.1:3747/wallpaper` (SAFE-07 loopback — matches T-09-03 mitigate)
- `DATA_DIR` resolved from `path.resolve('data')` at module load, never from user input (T-09-02 mitigate)
- Retention prune: `readdir` + mtime sort + `unlink` on `wallpaper-*.png` pattern only (T-09-04 mitigate)
- `isGenerating` concurrency guard + `noOverlap: true` on cron (T-09-05 mitigate)
- `process.once` SIGTERM/SIGINT handlers (T-09-06 mitigate)
- All failures logged via pino structured logger (T-09-07 mitigate)

## User Setup Required

**After `npm install`:** Run `npx playwright install chromium` to download the Chromium binary (~120MB). Required for the worker to generate wallpaper screenshots in production. See `docs/DEPLOYMENT.md` (Plan 04) for the full runbook.

## Next Phase Readiness
- **Plan 02 (route changes)**: `/wallpaper` route receives `?t=` query param from `buildWallpaperUrl()` — Plan 02 reads this param to display "Last updated" timestamp
- **Plan 03 (PowerShell apply)**: Call `setApplyWallpaper(spawnPowerShellApply)` from Plan 03's wiring step to inject the Windows COM wallpaper-set callback without modifying Plan 01's tests
- **Plan 04 (DEPLOYMENT.md)**: Document `npx playwright install chromium` post-install step, `npm run wallpaper:once` debug command (server must be running on 3747), DPI scaling note (100%), NSSM session 0 fix

---
*Phase: 09-desktop-wallpaper*
*Completed: 2026-05-24*

## Self-Check: PASSED

- `src/server/workers/wallpaper.ts` — FOUND
- `src/server/workers/wallpaper.test.ts` — FOUND
- `src/server/index.ts` — contains `startWallpaperWorker()`
- `package.json` — contains `wallpaper:once`
- Commits: `5b50939`, `d47b22f`, `ccc6402` — all present in git log
- SAFE-03: `new Date()` (no-arg only) — VERIFIED
- SAFE-07: `127.0.0.1:3747` hardcoded — VERIFIED
- Full suite: 493 tests pass, 0 regressions — VERIFIED
