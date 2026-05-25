---
phase: 09-desktop-wallpaper
fixed_at: 2026-05-24T13:06:40Z
review_path: .planning/phases/09-desktop-wallpaper/09-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 9: Code Review Fix Report

**Fixed at:** 2026-05-24T13:06:40Z
**Source review:** .planning/phases/09-desktop-wallpaper/09-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (CR-01, CR-02, WR-01, WR-02, WR-03)
- Fixed: 5
- Skipped: 0

## Fixed Issues

### CR-01: `playwright` and `node-cron` missing from `package.json`

**Files modified:** `package.json`
**Commit:** ce3a19a
**Applied fix:** Added `"node-cron": "^4.2.1"` and `"playwright": "^1.60.0"` to the `dependencies` block (after the `hono` entry, keeping alphabetical order). Both packages are required at runtime by the production NSSM service, so they belong in `dependencies` not `devDependencies`. `npm install --dry-run` reports "up to date" confirming the lock file already matched and the declarations are now in sync.

---

### CR-02: `wallpaper:once` script exits immediately — entry point never called

**Files modified:** `src/server/workers/wallpaper.ts`
**Commit:** 48ae542
**Applied fix:** Three changes in the file:
1. Added `import { fileURLToPath } from 'node:url'` to the import block.
2. Moved `setApplyWallpaper(spawnPowerShellApply)` to the top of `startWallpaperWorker()`, before the `--once` branch check, so the real apply implementation is wired in both the `--once` path and the normal cron path.
3. Added module-level entry-point guard at the bottom of the file (above `__resetForTests`):
   ```typescript
   if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
     startWallpaperWorker()
   }
   ```
   This causes `tsx src/server/workers/wallpaper.ts --once` to call `startWallpaperWorker()` rather than silently exiting.

---

### WR-01: `pruneOldWallpapers` — single `unlink` failure aborts all remaining deletes

**Files modified:** `src/server/workers/wallpaper.ts`
**Commit:** 0c60381
**Applied fix:** Replaced the bare `Promise.all(...unlinks)` with a version that attaches a `.catch` on each individual `unlink` call, logging a warning for each failure rather than propagating any rejection. Remaining files in the `toDelete` array continue to be processed even if one fails (e.g., locked by Windows Defender).

---

### WR-02: `buildWallpaperUrl()` called twice — log and screenshot have different timestamps

**Files modified:** `src/server/workers/wallpaper.ts`
**Commit:** 6e7ac67
**Applied fix:** Extracted `buildWallpaperUrl()` into a single `const wallpaperUrl` variable before the `logger.info` call. Both the log message and `takeScreenshot()` now reference the same variable, guaranteeing the logged URL and the fetched URL are identical.

---

### WR-03: Duplicate test in `hooks.test.ts` obscures Phase 9 intent

**Files modified:** `src/server/hooks.test.ts`
**Commit:** 5de0b95
**Applied fix:** Replaced the duplicate `typeof startWallpaperWorker === 'function'` assertion (line 35) with a distinct behavioral check: `expect(startWallpaperWorker.name).toBe('startWallpaperWorker')`. This distinguishes the real Phase 9 implementation (a named function declaration) from the original anonymous no-op stub, giving the test a meaningful purpose rather than repeating the type check that already appears at line 25.

---

## Test Results

Full test suite after all fixes: **517 passed, 1 skipped** (the skip is a pre-existing `wallpaper.test.ts` skip, not introduced by these changes).

Bonus verification: `npm install --dry-run` reports "up to date in 549ms" — `playwright@^1.60.0` and `node-cron@^4.2.1` are correctly declared in `package.json` and the lock file matches.

---

_Fixed: 2026-05-24T13:06:40Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
