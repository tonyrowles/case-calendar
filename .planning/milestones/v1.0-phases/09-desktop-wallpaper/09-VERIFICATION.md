---
phase: 09-desktop-wallpaper
verified: 2026-05-24T19:53:52Z
status: human_needed
score: 9/9
overrides_applied: 0
human_verification:
  - test: "Wallpaper applies on Windows display within ~10s of a deadline mutation"
    expected: "After editing or creating a deadline, Win+D shows an updated wallpaper within ~10 seconds"
    why_human: "Requires a live Windows session, a running NSSM service as an interactive-session user, and the Odyssey Neo G9 display physically connected"
  - test: "30-minute cron fires without user interaction and wallpaper updates"
    expected: "After leaving the app idle for 30 minutes, the wallpaper updates and the 'last updated' timestamp advances"
    why_human: "Cannot be verified without wall-clock time passing in a real Windows session"
  - test: "Wallpaper renders edge-to-edge at 7680x2160 on 57\" Odyssey Neo G9 with correct DPI"
    expected: "No black bars, no resampling artifacts; text crisp and legible; colors match in-app type palette exactly"
    why_human: "Requires physical display and Windows compositor — cannot be verified from WSL2 or by inspecting source code"
  - test: "NSSM ObjectName Session 0 fix delivers wallpaper to the interactive user desktop"
    expected: "After re-running nssm-install.ps1 -LogonUser '.\\<username>', Get-WmiObject Win32_Service shows StartName = .\\<username> and Win+D shows the wallpaper changing"
    why_human: "Requires a real Windows host with NSSM and an administrator shell; SCM/DPAPI interaction cannot be faked in tests"
  - test: "nssm-install.ps1 without -LogonUser still installs successfully as LocalSystem with Write-Warning output"
    expected: "Phase 6 backward-compat: service installs and starts; three Write-Warning lines appear about Session 0 wallpaper limitation"
    why_human: "Requires a Windows host with NSSM installed"
  - test: "npm run wallpaper:once with the Hono server running produces a PNG and applies the wallpaper"
    expected: "data/wallpaper-YYYY-MM-DDTHH-mm-ssZ.png is created; filename has no colons; Win+D shows it; exit code 0"
    why_human: "Requires Playwright Chromium installed, Hono server on 3747, and Windows for the apply step"
---

# Phase 9: Desktop Wallpaper Verification Report

**Phase Goal:** The lawyer's Windows desktop wallpaper automatically updates every 30 minutes (and within ~10 seconds of any deadline change) to show a 7680×2160 screenshot of upcoming deadlines — with a "last updated" timestamp, per-monitor DPI correct on the 57" Odyssey Neo G9.

**Verified:** 2026-05-24T19:53:52Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC-1 | After save/edit, desktop wallpaper updates within ~10s — no manual action | ? HUMAN NEEDED | `onMutation(triggerDebouncedScreenshot)` wired in `startWallpaperWorker()`; `DEBOUNCE_MS = 10_000`; `setApplyWallpaper(spawnPowerShellApply)` called before cron/mutation can fire. Automated test T11 proves debounce logic. Actual Windows wallpaper change requires human smoke on a live session. |
| SC-2 | Wallpaper refreshes on 30-min schedule; "last updated" timestamp visible | ? HUMAN NEEDED | `cron.schedule('*/30 * * * *', ...)` with `noOverlap: true` in `wallpaper.ts:215–226`; `?t=<unix-ms>` query param drives `Last updated {format}` footer in `wallpaper.tsx:177–183`. Automated tests T9, T10, T-W06-01..03 cover mechanics. Actual refresh cycle requires wall-clock time on a real machine. |
| SC-3 | Renders correctly at 7680×2160 on Odyssey Neo G9; colors match in-app palette | ? HUMAN NEEDED | Playwright `viewport: { width: 7680, height: 2160 }, deviceScaleFactor: 1`; `useTypeColors()` hook pulls colors from DB (HOOK-05). DPI guidance documented in `docs/DEPLOYMENT.md ### DPI Scaling`. Physical display verification is inherently human. |

**Score:** 0/3 truths fully automatable (all require human confirmation). All automated sub-checks PASS — human smoke is the only gap.

### WALL-01..07 Requirements Coverage

| ID | Requirement | Status | Evidence |
|----|-------------|--------|----------|
| WALL-01 | Background worker generates PNG screenshot via Playwright | VERIFIED | `wallpaper.ts:67–101` — `chromium.launch({headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']})`, `browser.newContext({viewport: {width:7680, height:2160}, deviceScaleFactor:1})`, `page.goto(url, {waitUntil:'networkidle', timeout:30_000})`, `page.waitForTimeout(200)`, `page.screenshot({path})` — 16 tests GREEN in `wallpaper.test.ts` |
| WALL-02 | PNG written to `data/wallpaper-{timestamp}.png` with Windows-safe filename | VERIFIED | `buildTimestampFilename()` at `wallpaper.ts:53–57` uses `new Date().toISOString().replace(/:/g, '-').replace(/\.\d{3}/, '')` → `2026-05-24T14-30-45Z`; retention prune in `pruneOldWallpapers()` keeps 10 newest by mtime; test T5 asserts no colons; test T6 asserts exactly 10 files retained |
| WALL-03 | PowerShell IDesktopWallpaper COM SetWallpaper (not SystemParametersInfo) | VERIFIED (code) | `wallpaper-set.ps1:28` — `[Type]::GetTypeFromCLSID([Guid]'{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')` + `$wallpaper.SetWallpaper($null, $resolved)`; `SystemParametersInfo` absent from file (grep confirms); `spawn-apply.ts` spawns `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ... -Path`; 6 tests GREEN in `spawn-apply.test.ts`; deployment side: `nssm-install.ps1 -LogonUser` documented and coded |
| WALL-04 | 30-minute node-cron schedule | VERIFIED | `cron.schedule('*/30 * * * *', ..., {timezone: process.env.TZ ?? 'America/Los_Angeles', noOverlap: true, name: 'wallpaper-cron'})` at `wallpaper.ts:215–226`; tests T9, T10 verify expression and options |
| WALL-05 | Debounced within ~10s of any deadline mutation | VERIFIED | `triggerDebouncedScreenshot()` at `wallpaper.ts:179–187`; `onMutation(triggerDebouncedScreenshot)` at line 230; test T11 proves 3 rapid calls → 1 screenshot after 10s; test T12 confirms onMutation subscription |
| WALL-06 | "Last updated" timestamp visible on wallpaper image | VERIFIED | `wallpaper.tsx:85–88` reads `?t=` param, falls back to `new Date()`; `format(lastUpdated, "h:mm a 'on' MMM d, yyyy")`; `<span data-testid="wallpaper-timestamp">Last updated {timestampStr}</span>` at line 177–183; 6 WALL-06 tests pass in `wallpaper.test.tsx` |
| WALL-07 | DPI handling documented for 57" Odyssey Neo G9 | VERIFIED (docs) | `docs/DEPLOYMENT.md:353` — `### DPI Scaling` documents 100% recommendation + 125% behavior; Playwright `deviceScaleFactor: 1` matches Windows 100% scaling; physical display check is human |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/workers/wallpaper.ts` | Full worker (≥120 lines) | VERIFIED | 270 lines; exports `startWallpaperWorker`, `setApplyWallpaper`, `triggerDebouncedScreenshot`, `generateAndApplyWallpaper`, `__resetForTests`, `DATA_DIR`, `ApplyWallpaperFn` |
| `src/server/workers/wallpaper.test.ts` | Unit coverage WALL-01/02/04/05 (≥180 lines, ≥16 tests) | VERIFIED | 519 lines; 16+ tests covering all five describe blocks; mocks for playwright, node-cron, queries, spawn-apply |
| `src/server/workers/spawn-apply.ts` | spawnPowerShellApply + buildPowerShellArgs | VERIFIED | 68 lines; exports `spawnPowerShellApply`, `buildPowerShellArgs`, `__setSpawnForTests`, `__resetSpawnForTests` |
| `src/server/workers/spawn-apply.test.ts` | Unit coverage for argv shape, exit codes, stderr (≥80 lines) | VERIFIED | 90 lines; 6 tests GREEN |
| `src/server/index.ts` | `startWallpaperWorker()` call inside VITEST guard | VERIFIED | Line 108: `startWallpaperWorker()` inside `if (process.env.VITEST !== 'true')` block; import at line 26 |
| `src/client/routes/wallpaper.tsx` | 3-column layout, `?t=` timestamp, empty state | VERIFIED | 185 lines; 3 columns (priority/current/later), 5 bucket sections, `data-testid="wallpaper-timestamp"`, `position: 'relative'`, `gridTemplateColumns: 'repeat(3, 1fr)'` |
| `src/client/routes/wallpaper.test.tsx` | WALL-06 coverage (≥280 lines, ≥17 tests) | VERIFIED | 354 lines; 17 tests including WALL-06 describe block |
| `scripts/wallpaper-set.ps1` | IDesktopWallpaper COM via CLSID | VERIFIED | 39 lines; CLSID `C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD` present; `SetWallpaper($null, $resolved)`; `Mandatory=$true`; `Set-StrictMode -Version Latest`; `Test-Path` + `Resolve-Path`; no `SystemParametersInfo` |
| `scripts/nssm-install.ps1` | -LogonUser parameter for Session 0 fix | VERIFIED | 8 occurrences of `LogonUser`; `ObjectName` conditional block at lines 100–113; backwards-compatible (LocalSystem path with warnings when -LogonUser omitted) |
| `docs/DEPLOYMENT.md` | Phase 9 section with 9 subsections | VERIFIED | `## Desktop Wallpaper (Phase 9)` at line 270; subsections: Overview, Install Playwright Chromium, NSSM Session 0 Fix (line 302), Task Scheduler Alternative, DPI Scaling (line 353), File Retention, Manual Debug (line 373), Resource Usage, Troubleshooting |
| `README.md` | Desktop Wallpaper subsection | VERIFIED | `## Desktop Wallpaper` at line 35; cross-link to `./docs/DEPLOYMENT.md#desktop-wallpaper-phase-9` |
| `tests/docs-exist.test.ts` | Phase 9 anchors | VERIFIED | 11 new anchors added (WALL-03/07 category); describe label updated to include Phase 9; all 51 docs-exist tests pass |
| `package.json` | `wallpaper:once` script | VERIFIED | `"wallpaper:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/wallpaper.ts --once"` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `wallpaper.ts startWallpaperWorker` | `queries.ts onMutation()` | `onMutation(triggerDebouncedScreenshot)` at line 230 | WIRED | Import at line 15; subscription confirmed in code and test T12 |
| `wallpaper.ts startWallpaperWorker` | `playwright chromium.launch` | Persistent browser created once at startup | WIRED | `launchBrowser()` at line 204; `chromium.launch({headless:true, args:[...]})` |
| `wallpaper.ts startWallpaperWorker` | `node-cron schedule` | `*/30 * * * *` with timezone + noOverlap | WIRED | `cron.schedule(CRON_EXPR, ..., {timezone, noOverlap: true})` at line 215 |
| `src/server/index.ts` | `startWallpaperWorker` | Fire-and-forget inside `serve()` callback under VITEST guard | WIRED | Line 108; import at line 26; guard confirmed at line 93 |
| `wallpaper.ts` | `spawn-apply.ts spawnPowerShellApply` | `setApplyWallpaper(spawnPowerShellApply)` at line 212 | WIRED | Before cron registration; plan 03 task 3 wired correctly |
| `spawn-apply.ts` | `scripts/wallpaper-set.ps1` | `child_process.spawn powershell.exe -File scripts/wallpaper-set.ps1 -Path` | WIRED | `PS1_PATH = path.resolve('scripts/wallpaper-set.ps1')` at line 5; argv built in `buildPowerShellArgs()` |
| `scripts/wallpaper-set.ps1` | Windows IDesktopWallpaper COM | `GetTypeFromCLSID(C2CF3110-...) + SetWallpaper($null, path)` | WIRED | Lines 28–36; CLSID exact match; `$null` monitorID for all-monitors apply |
| `wallpaper.tsx` | `groupByBucket()` | All 5 buckets consumed | WIRED | `groupByBucket(deadlines, todayStr)` at line 92; all 5 keys used in `visibleBuckets` |
| `wallpaper.tsx` | `useTypeColors()` | `getColor`, `typesById` used in every BucketSection | WIRED | Line 67; passed to all 5 `BucketSection` instances |
| `wallpaper.tsx` | `useSearchParams` | `?t=` param read and parsed | WIRED | Line 72; `searchParams.get('t')` at line 85; `Number.isFinite` guard at line 87 |
| `README.md` | `docs/DEPLOYMENT.md#desktop-wallpaper-phase-9` | Anchor cross-link | WIRED | Line 39 of README.md |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| `wallpaper.tsx` | `deadlines` (rendered in WallpaperPill) | `useQuery({queryFn: getDeadlines})` → `fetch('/api/deadlines')` → Hono route → `prisma`/Drizzle SQLite query | Yes — live DB query | FLOWING |
| `wallpaper.tsx` | `typesById`, `getColor` | `useTypeColors()` → `useQuery({queryFn: getDeadlineTypes})` → `fetch('/api/deadline-types')` → SQLite | Yes — live DB query | FLOWING |
| `wallpaper.tsx` | `timestampStr` | `searchParams.get('t')` → `Number()` → `new Date(tNumber)` → `format()` | Yes — real timestamp from worker URL param | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| 517 tests pass (all phases) | `./node_modules/.bin/cross-env TZ=America/Los_Angeles ./node_modules/.bin/vitest run` | "517 passed, 1 skipped" | PASS |
| `wallpaper.ts` exports `startWallpaperWorker` | `grep -c "export function startWallpaperWorker" src/server/workers/wallpaper.ts` | 1 | PASS |
| SAFE-07 loopback preserved | `grep -c "127.0.0.1:3747" src/server/workers/wallpaper.ts` | 1 (WALLPAPER_URL_BASE) | PASS |
| SAFE-03 no string-arg new Date | `grep -n "new Date(" src/server/workers/wallpaper.ts` returns only no-arg call | `new Date()` only (line 56) | PASS |
| SAFE-03 in wallpaper.tsx | `grep -n "new Date(" src/client/routes/wallpaper.tsx` | Only `new Date()` (line 77) and `new Date(tNumber)` numeric-arg (line 87) | PASS |
| CLSID in wallpaper-set.ps1 | `grep -c "C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD" scripts/wallpaper-set.ps1` | 2 (comment + code) | PASS |
| No SystemParametersInfo | `grep "SystemParametersInfo" scripts/wallpaper-set.ps1` | (empty — not present) | PASS |
| nssm-install.ps1 LogonUser | `grep -c "LogonUser" scripts/nssm-install.ps1` | 8 | PASS |
| wallpaper:once in package.json | `grep -c "wallpaper:once" package.json` | 1 | PASS |
| DEPLOYMENT.md has NSSM Session 0 Fix | `grep -c "### NSSM Session 0 Fix" docs/DEPLOYMENT.md` | 1 | PASS |

### Probe Execution

Step 7c: SKIPPED — no `scripts/*/tests/probe-*.sh` files found; phase does not declare probes.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| WALL-01 | 09-01 | Playwright screenshot worker | SATISFIED | `chromium.launch`, `page.screenshot`, persistent browser lifecycle in `wallpaper.ts` |
| WALL-02 | 09-01 | PNG to `data/wallpaper-{timestamp}.png` | SATISFIED | `buildTimestampFilename()` + `pruneOldWallpapers()` + retention tests |
| WALL-03 | 09-03, 09-04 | PowerShell IDesktopWallpaper COM | SATISFIED (code+docs) | PS1 with CLSID; spawn-apply; nssm-install.ps1 -LogonUser; DEPLOYMENT.md |
| WALL-04 | 09-01 | 30-minute cron schedule | SATISFIED | `cron.schedule('*/30 * * * *', ..., {noOverlap: true})` |
| WALL-05 | 09-01 | Debounced within ~10s of mutation | SATISFIED | `onMutation(triggerDebouncedScreenshot)` + 10s trailing-edge debounce |
| WALL-06 | 09-02 | "Last updated" timestamp on wallpaper | SATISFIED | `?t=<unix-ms>` → `format(lastUpdated, ...)` → `data-testid="wallpaper-timestamp"` |
| WALL-07 | 09-04 | DPI handling documented for Odyssey Neo G9 | SATISFIED (docs) | `### DPI Scaling` in DEPLOYMENT.md; `deviceScaleFactor: 1` in code |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/server/workers/wallpaper.ts` | 36 | `/* default: no-op; Plan 03 will call setApplyWallpaper(spawnPowerShellApply) */` in default impl | Info | Comment is stale post-Plan-03 (setApplyWallpaper IS called in startWallpaperWorker line 212), but the no-op default is correct behavior (Plan 03 wires the real impl on startup). Not a blocker. |

No `TBD`, `FIXME`, or `XXX` markers found in any Phase 9 modified file.

### Human Verification Required

#### 1. Wallpaper Applies on Windows Within ~10 Seconds of a Mutation

**Test:** With the NSSM service running as a logged-in user account (not LocalSystem), edit or create a deadline in the browser, then press Win+D within 15 seconds.
**Expected:** The desktop wallpaper has updated to show the change (new deadline visible, or "last updated" timestamp advanced).
**Why human:** Requires a live Windows session, an interactive-session NSSM service account, and the wallpaper compositor — none of which are accessible from WSL2 or automated tests.

#### 2. 30-Minute Cron Fires Without User Interaction

**Test:** Leave the app completely idle for 30 minutes. Check `data/wallpaper-*.png` for a new file and observe Win+D.
**Expected:** A new PNG appears in `data/` with a timestamp ~30 minutes later than the previous one; the wallpaper on the desktop updates.
**Why human:** Cannot verify without wall-clock time passing in a real Windows session.

#### 3. Wallpaper Renders Edge-to-Edge at 7680×2160 on Odyssey Neo G9

**Test:** After a wallpaper update, press Win+D on the machine connected to the 57" Odyssey Neo G9 at 100% DPI scaling.
**Expected:** The wallpaper fills the screen edge-to-edge with no black bars, text is crisp and legible, and deadline type colors exactly match the in-app list view palette.
**Why human:** Physical display and Windows compositor verification; cannot be inferred from code inspection.

#### 4. NSSM Session 0 Fix Delivers Wallpaper to Interactive Desktop

**Test:** Run `pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1 -LogonUser '.\<your-username>'` (prompted for password). Then verify with `Get-WmiObject Win32_Service -Filter "Name='CaseCalendar'" | Select-Object StartName`.
**Expected:** `StartName` shows `.\<your-username>` (not `LocalSystem`); after next cron tick or mutation, the wallpaper changes on the interactive desktop.
**Why human:** Requires Windows host with NSSM, administrator shell, and SCM/DPAPI interaction.

#### 5. Backward-Compatible nssm-install.ps1 Without -LogonUser

**Test:** Run `pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1` with no -LogonUser argument.
**Expected:** Three `Write-Warning` lines appear about Session 0 limitation; service still installs and starts as LocalSystem (Phase 6 behavior preserved).
**Why human:** Requires Windows host with NSSM.

#### 6. npm run wallpaper:once Produces PNG and Applies Wallpaper

**Test:** With Hono server running on 127.0.0.1:3747 and Playwright Chromium installed, run `npm run wallpaper:once` from the project root.
**Expected:** A `data/wallpaper-YYYY-MM-DDTHH-mm-ssZ.png` file appears (no colons in name); on Windows, Win+D shows the new wallpaper; process exits with code 0.
**Why human:** Requires Playwright Chromium binary (`npx playwright install chromium`), running server, and Windows for the apply step.

### Gaps Summary

No code gaps found. All 7 WALL requirements have complete implementations in code and documentation. The phase is blocked from `passed` status solely by 6 human verification items that require a live Windows environment with an Odyssey Neo G9 display, NSSM, and Playwright Chromium — none of which are testable from WSL2 or automated test runners.

The automated verification evidence is strong:
- 517 tests pass (0 failures, 1 intentional skip)
- All key links verified in source code
- Data flows traced to live SQLite queries
- SAFE-03 and SAFE-07 constraints preserved
- No debt markers (TBD/FIXME/XXX) in any Phase 9 file

---

_Verified: 2026-05-24T19:53:52Z_
_Verifier: Claude (gsd-verifier)_
