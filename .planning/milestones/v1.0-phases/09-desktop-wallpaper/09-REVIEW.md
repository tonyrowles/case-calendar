---
phase: 09-desktop-wallpaper
reviewed: 2026-05-24T20:30:00Z
depth: standard
files_reviewed: 14
files_reviewed_list:
  - src/server/workers/wallpaper.ts
  - src/server/workers/wallpaper.test.ts
  - src/server/workers/spawn-apply.ts
  - src/server/workers/spawn-apply.test.ts
  - src/server/index.ts
  - src/server/hooks.test.ts
  - src/client/routes/wallpaper.tsx
  - src/client/routes/wallpaper.test.tsx
  - scripts/wallpaper-set.ps1
  - scripts/nssm-install.ps1
  - docs/DEPLOYMENT.md
  - README.md
  - tests/docs-exist.test.ts
  - package.json
findings:
  critical: 2
  warning: 3
  info: 4
  total: 9
status: issues_found
---

# Phase 9: Code Review Report

**Reviewed:** 2026-05-24T20:30:00Z
**Depth:** standard
**Files Reviewed:** 14
**Status:** issues_found

## Summary

Phase 9 wires four Phase-1 stubs into a functional desktop-wallpaper pipeline: Playwright headless screenshot, node-cron scheduling, mutation debounce, PowerShell COM apply, and the 3-column `/wallpaper` route polish. The architecture is sound and the security requirements (SAFE-07 loopback, SAFE-03 no string-arg `new Date()`, CLSID hardcoding, argv-not-interpolation for the path argument) are all correctly satisfied. The test coverage is thorough at 16+ worker unit tests and 17+ client route tests.

Two blockers prevent the documented operational commands from working on a fresh clone:

1. `playwright` and `node-cron` are present in `node_modules` (currently installed) but absent from `package.json`. Any fresh `npm install` will not install them and the server will crash at startup.
2. The `wallpaper:once` debug command (`npm run wallpaper:once`) exits immediately without taking a screenshot because `wallpaper.ts` has no module-level entry-point guard calling `startWallpaperWorker()` when run directly via `tsx`.

The focus-area checks all pass cleanly: debounce correctness is correct (clearTimeout before setTimeout, single shared timer ref, `isGenerating` guard for cron-during-debounce), retention pruning uses mtime sort with `wallpaper-*.png` glob only, PowerShell injection is prevented (path passed as argv element not interpolated), CLSID matches exactly, cross-platform guard is in place, NSSM `-LogonUser` backward compat is correct, DEPLOYMENT.md operator readiness is comprehensive.

---

## Critical Issues

### CR-01: `playwright` and `node-cron` missing from `package.json`

**File:** `package.json`
**Issue:** Both `playwright@1.60.0` and `node-cron@4.2.1` are present in `node_modules` (apparently installed manually) but are not declared in either `dependencies` or `devDependencies`. Any developer or CI environment running a fresh `npm install` will not install these packages. The Hono server imports both at startup (`src/server/workers/wallpaper.ts` lines 12–13); the first cron tick or mutation will throw `Cannot find package 'playwright'` / `Cannot find package 'node-cron'` and crash the worker or the server.

The RESEARCH.md explicitly states `playwright` must go in `dependencies` (not `devDependencies`) because it runs in the production NSSM service.

**Fix:** Add both packages to `dependencies` in `package.json`:
```json
"node-cron": "^4.2.1",
"playwright": "^1.60.0",
```
Then run `npm install` and commit the updated `package-lock.json`.

---

### CR-02: `wallpaper:once` script exits immediately — entry point never called

**File:** `src/server/workers/wallpaper.ts:191–201` and `package.json:20`
**Issue:** The `wallpaper:once` npm script is `tsx src/server/workers/wallpaper.ts --once`. When `tsx` loads `wallpaper.ts` as a script, it evaluates all top-level code (variable initializations and function declarations) then exits. There is no top-level code that calls `startWallpaperWorker()`, so the `process.argv.includes('--once')` check inside `startWallpaperWorker()` is never reached. The command exits with code 0 having done nothing — no browser launch, no screenshot, no apply.

This also means there is no way to manually test the full pipeline as documented in `docs/DEPLOYMENT.md ### Manual Debug: wallpaper:once`.

Secondary issue in the same `--once` path: even if `startWallpaperWorker()` were called, the `--once` IIFE (lines 194–200) does not call `setApplyWallpaper(spawnPowerShellApply)`, so `applyWallpaperImpl` stays as the default no-op and wallpaper apply is silently skipped even on Windows.

**Fix:** Add a module-level entry-point guard at the bottom of `wallpaper.ts`, and move `setApplyWallpaper` before the `--once` branch:

```typescript
// Bottom of wallpaper.ts — entry point when run directly via tsx
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startWallpaperWorker()
}
```

And restructure `startWallpaperWorker()` so `setApplyWallpaper(spawnPowerShellApply)` is called before the `--once` branch check:

```typescript
export function startWallpaperWorker(): void {
  // Wire apply impl unconditionally (needed in both --once and normal paths)
  setApplyWallpaper(spawnPowerShellApply)

  if (process.argv.includes('--once')) {
    ;(async () => {
      await launchBrowser()
      await generateAndApplyWallpaper()   // now uses real apply impl
      await closeBrowser()
      process.exit(0)
    })()
    return
  }
  // ... rest of normal startup path
}
```

Add `import { fileURLToPath } from 'node:url'` at the top of the file.

---

## Warnings

### WR-01: `pruneOldWallpapers` — single `unlink` failure aborts all remaining deletes

**File:** `src/server/workers/wallpaper.ts:122`
**Issue:** `Promise.all(toDelete.map(({ file }) => unlink(...)))` will reject on the first failed `unlink` (e.g., file locked by Windows Defender during scan), propagating the rejection up through `generateAndApplyWallpaper`'s outer `catch`. The remaining files in the `toDelete` array are never deleted. Over time this could lead to unbounded growth in `data/` if deletions consistently fail.

The outer catch re-logs at `error` level and resets `isGenerating`, so the worker does not crash — the invariant is preserved. But the retention limit is violated silently when a subset of unlinking fails.

**Fix:** Wrap each `unlink` individually to swallow per-file errors:

```typescript
await Promise.all(
  toDelete.map(({ file }) =>
    unlink(path.join(DATA_DIR, file)).catch((err) =>
      logger.warn({ err, file }, 'wallpaper: failed to prune old PNG — skipping')
    )
  )
)
```

---

### WR-02: `buildWallpaperUrl()` called twice — log message and screenshot URL have different timestamps

**File:** `src/server/workers/wallpaper.ts:150,154`
**Issue:** `buildWallpaperUrl()` calls `Date.now()` internally. It is called once for the `logger.info` message (line 150) and again for `takeScreenshot()` (line 154). The two calls produce different Unix timestamps (typically a few milliseconds apart). The URL captured in the log differs from the URL actually fetched by Playwright, and the `?t=` timestamp rendered in the wallpaper image (which drives the "Last updated" footer) does not match the logged URL.

In practice the delta is a few ms and has no functional impact, but it can confuse debugging when the logged URL and the image-embedded timestamp disagree.

**Fix:** Compute the URL once and reuse it:

```typescript
const wallpaperUrl = buildWallpaperUrl()
logger.info({ url: wallpaperUrl, path: absolutePath }, 'wallpaper: generating screenshot')
await takeScreenshot(wallpaperUrl, absolutePath)
```

---

### WR-03: Duplicate test in `hooks.test.ts` obscures Phase 9 intent

**File:** `src/server/hooks.test.ts:25–27` and `src/server/hooks.test.ts:35–38`
**Issue:** Two tests in the `HOOK-02` describe block assert `typeof startWallpaperWorker === 'function'` using identical logic. The second test (line 35) was intended to document "Phase 9: no longer a no-op" but the assertion body is identical to the first (line 25) — it checks type, not behavior. A caller reading the test suite sees two tests that do the same thing, with no differentiation.

**Fix:** Remove the duplicate or replace it with a meaningful behavioral assertion. For example, verifying the function executes without throwing when called in a controlled context, or verifying that `startWallpaperWorker` is not the original stub no-op.

---

## Info

### IN-01: Unused `browser` variable in test T5

**File:** `src/server/workers/wallpaper.test.ts:210`
**Issue:** `const browser = await (chromium.launch as ...).mock.results[0]?.value` is evaluated before `wp.generateAndApplyWallpaper()` is called. At evaluation time `mock.results[0]` is `undefined` (no calls yet), so `browser` is `undefined`. The variable is never referenced after its declaration. TypeScript may not flag this because the type is not `never`.

**Fix:** Remove line 210. The T5 test does not need this variable.

---

### IN-02: `filterCompleted` is functionally redundant — `groupByBucket` already excludes all completed deadlines

**File:** `src/client/routes/wallpaper.tsx:93–101`
**Issue:** `filterCompleted` filters out `completedAt !== null` items from today/thisWeek/nextWeek/later buckets when `showCompleted=false`. However, `groupByBucket` (per `src/shared/lib/buckets.ts:99`) already excludes ALL items with `completedAt !== null` from every bucket before returning. The result is that `filterCompleted` always receives arrays with no completed items and the filter is a no-op. Conversely, `showCompleted=true` passes the array through unchanged — but those arrays also have no completed items, so showing completed does nothing.

The `eslint-disable-next-line react-hooks/exhaustive-deps` comment at line 100 suppresses a lint warning for a stale closure that has no actual effect.

This was likely intentional per test T-W06-06 (which verifies completed items never appear regardless of `?completed=`), but the `filterCompleted` function and the `showCompleted` state are dead code that could mislead future maintainers.

**Fix:** Document that the wallpaper view never renders completed deadlines (by design) and simplify the bucket computation:

```typescript
const visibleBuckets = useMemo(() => ({
  overdue:  buckets.overdue,
  today:    buckets.today,
  thisWeek: buckets.thisWeek,
  nextWeek: buckets.nextWeek,
  later:    buckets.later,
}), [buckets])
// Remove filterCompleted, showCompleted state, and the eslint-disable comment.
```

---

### IN-03: `-LogonPassword` plaintext CLI parameter in `nssm-install.ps1`

**File:** `scripts/nssm-install.ps1:19`
**Issue:** The `[string]$LogonPassword = ""` parameter allows the password to be passed as a plaintext CLI argument (e.g., `-LogonPassword "mypassword"`). If invoked this way, the password is visible in shell history, process listings (`Get-Process`, Task Manager), and any audit logs that capture command-line arguments.

The DEPLOYMENT.md correctly promotes the interactive prompt path (`Read-Host -AsSecureString`) as the default, and the `ZeroFreeBSTR` cleanup is correct. However, the parameter itself creates a temptation for automation scripts to pass the password insecurely.

**Fix (optional):** Mark `$LogonPassword` as `[SecureString]` type to force callers to use `ConvertTo-SecureString` at the call site, or remove the parameter entirely and always prompt. Alternatively, add a comment warning against `-LogonPassword` CLI usage:

```powershell
# WARNING: Do NOT pass -LogonPassword on the command line — it appears in shell history.
# Omit this parameter; the script will prompt securely via Read-Host -AsSecureString.
[string]$LogonPassword = ""
```

---

### IN-04: `h-full` in empty-state div causes off-center visual centering

**File:** `src/client/routes/wallpaper.tsx:136`
**Issue:** The empty-state `div` uses `className="flex flex-col items-center justify-center h-full gap-4"`. In a block formatting context, `h-full` (height: 100%) resolves to the height of the nearest block ancestor with a defined height — which is `wallpaper-root` at 2160px. Because the `header` element above the empty-state div already occupies approximately 80–100px of that space, the 2160px-tall empty-state div overflows the visual area below the header (clipped by `overflow: hidden`). The "All caught up" content is centered in the full 2160px, not the remaining 2060px below the header, causing it to appear slightly low.

This is visible only in the Playwright screenshot rendering. The non-empty grid path correctly uses `height: calc(2160px - 80px - 64px - 64px)` (line 145) to account for the header and padding.

**Fix:** Match the grid's approach for the empty state:

```jsx
<div className="flex flex-col items-center justify-center gap-4"
     style={{ height: 'calc(2160px - 80px - 64px - 64px)' }}>
```

---

_Reviewed: 2026-05-24T20:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
