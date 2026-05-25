---
phase: 09-desktop-wallpaper
plan: "03"
subsystem: wallpaper-apply
tags: [wallpaper, powershell, com, idesktopwallpaper, child_process, spawn]
dependency_graph:
  requires: ["09-01"]
  provides: ["WALL-03-code"]
  affects: ["scripts/wallpaper-set.ps1", "src/server/workers/spawn-apply.ts", "src/server/workers/wallpaper.ts"]
tech_stack:
  added: []
  patterns:
    - "child_process.spawn with array argv (no shell injection surface)"
    - "DI seam via module-level variable + __setSpawnForTests for unit testing without PowerShell"
    - "IDesktopWallpaper COM via GetTypeFromCLSID + Activator.CreateInstance + SetWallpaper(null, path)"
key_files:
  created:
    - src/server/workers/spawn-apply.ts
    - src/server/workers/spawn-apply.test.ts
  modified:
    - scripts/wallpaper-set.ps1
    - src/server/workers/wallpaper.ts
    - src/server/workers/wallpaper.test.ts
    - src/server/hooks.test.ts
decisions:
  - "setApplyWallpaper(spawnPowerShellApply) placed after launchBrowser().catch and BEFORE cron.schedule so first tick has impl wired"
  - "spawn-apply DI seam uses module-level let + __setSpawnForTests to avoid vitest hoisting complications"
  - "wallpaper.test.ts gets vi.mock('./spawn-apply.js') so Plan 01 tests are not affected by new import"
  - "hooks.test.ts HOOK-03 describe renamed to WALL-03 IDesktopWallpaper COM; # TODO assertion replaced with CLSID assertion"
metrics:
  duration: "~12 minutes"
  completed: "2026-05-24"
  tasks_completed: 3
  files_changed: 6
---

# Phase 9 Plan 03: PowerShell IDesktopWallpaper COM + spawn-apply wiring Summary

**One-liner:** IDesktopWallpaper COM SetWallpaper script via CLSID `{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}` wired into wallpaper worker through a testable `child_process.spawn` module.

## What Was Built

### Task 1: scripts/wallpaper-set.ps1 — IDesktopWallpaper COM

Replaced the 2-line `# TODO` placeholder with a production-grade PowerShell script:
- Uses `[Type]::GetTypeFromCLSID([Guid]'{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')` + `[Activator]::CreateInstance($type)`
- `$wallpaper.SetWallpaper($null, $resolved)` — `$null` monitorID applies to all monitors
- Mandatory `-Path` parameter (fails fast if missing)
- `Test-Path` preflight + `Resolve-Path` for absolute path (IDesktopWallpaper requires absolute)
- `Set-StrictMode -Version Latest` + `$ErrorActionPreference = 'Stop'` + UTF8 console encoding
- Exits non-zero on COM failure so Node sees stderr; no `SystemParametersInfo` calls

**Commit:** 2d08975

### Task 2: src/server/workers/spawn-apply.ts + spawn-apply.test.ts

New module wrapping `child_process.spawn` with DI seam for testing without PowerShell installed:
- `buildPowerShellArgs(absolutePngPath)`: pure function returning locked argv order (`-NoProfile -NonInteractive -ExecutionPolicy Bypass -File <ps1> -Path <png>`)
- `spawnPowerShellApply(absolutePngPath)`: Promise resolves on exit code 0; rejects on non-zero exit with `code`, `stderr`, `stdout` attached to Error
- `__setSpawnForTests` / `__resetSpawnForTests` DI seam: fake `ChildProcess` EventEmitter for unit tests
- `WALLPAPER_POWERSHELL_BIN` env override for non-Windows environments

**Test count:** 6 tests — argv shape, path verbatim, exit 0 resolve, exit 1 reject, ENOENT error event, env override

**Commit:** 5049bb5

### Task 3: Wiring + hooks.test.ts update

**wallpaper.ts:**
- Added `import { spawnPowerShellApply } from './spawn-apply.js'`
- Added `setApplyWallpaper(spawnPowerShellApply)` call immediately after `launchBrowser().catch()` and BEFORE `cron.schedule()` — ensures the first cron tick and first mutation debounce have the real impl wired

**wallpaper.test.ts:**
- Added `vi.mock('./spawn-apply.js', ...)` so Plan 01 tests are not broken by the new import (the apply function is still overridden via `wp.setApplyWallpaper(vi.fn())` inside tests that need it)

**hooks.test.ts:**
- Renamed `describe('HOOK-03: scripts/wallpaper-set.ps1 placeholder exists')` to `describe('WALL-03: scripts/wallpaper-set.ps1 implements IDesktopWallpaper COM (Phase 9)')`
- Removed the `# TODO` assertion (placeholder assertion no longer valid)
- Added assertion verifying CLSID presence, `SetWallpaper` presence, and `not.toContain('# TODO')`

**Commit:** a174b57

## Test Results

- `spawn-apply.test.ts`: 6 tests, all GREEN
- `wallpaper.test.ts` (Plan 01): all GREEN with vi.mock for spawn-apply
- `hooks.test.ts`: all GREEN with updated WALL-03 assertions
- Full suite: 505 tests pass, 1 skipped — no regressions

## Requirements Completed

- **WALL-03 (code-side):** IDesktopWallpaper COM SetWallpaper wired end-to-end via PowerShell script + Node spawn module + worker registration
- Note: WALL-03 deployment side (NSSM ObjectName Session 0 fix + DEPLOYMENT.md docs) is Plan 04's responsibility

## Threat Dispositions (from plan threat model)

| Threat | Disposition | Notes |
|--------|-------------|-------|
| T-09-12: absolutePngPath argv injection | Mitigated | spawn() array-form argv; no shell; path is worker-generated timestamp filename |
| T-09-13: PS1 -ExecutionPolicy Bypass privilege | Accepted | PS1 path hardcoded to `scripts/wallpaper-set.ps1` via `path.resolve` at module load |
| T-09-14: powershell.exe hang | Partially mitigated | -NonInteractive prevents prompt hangs; 30s timeout deferred to Plan 04 |
| T-09-15: Session 0 HRESULT failure | Mitigated (detection) | PS1 exits non-zero; Node logs warn; Plan 04 fixes NSSM ObjectName |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. All functionality is implemented. The only deferred item is the NSSM Session 0 deployment fix (Plan 04) which is architectural, not a code stub.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced.

## Self-Check: PASSED

- scripts/wallpaper-set.ps1: FOUND with CLSID C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD
- src/server/workers/spawn-apply.ts: FOUND
- src/server/workers/spawn-apply.test.ts: FOUND
- Commits: 2d08975, 5049bb5, a174b57 — all verified in git log
- grep -c "setApplyWallpaper(spawnPowerShellApply)" src/server/workers/wallpaper.ts: 2 (1 call + 1 comment)
- grep -c "# TODO" scripts/wallpaper-set.ps1: 0
- Full suite: 505 passed, 0 failed
