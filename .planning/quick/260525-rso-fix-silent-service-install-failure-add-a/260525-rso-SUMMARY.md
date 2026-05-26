---
phase: quick-260525-rso
plan: 01
subsystem: ops-deployment
tags: [bug-fix, powershell, nssm, windows, elevation, error-handling]
requires: []
provides: ["elevation-gated NSSM install", "Invoke-Nssm exit-code helper"]
affects: ["scripts/nssm-install.ps1", "scripts/setup.ps1"]
tech_added: []
patterns: ["WindowsPrincipal IsInRole Administrator pre-check", "splat-and-gate native command helper"]
files_created: []
files_modified:
  - scripts/nssm-install.ps1
  - scripts/setup.ps1
decisions:
  - "Elevation enforced at TWO entry points (nssm-install.ps1 and setup.ps1) -- defense in depth so direct invocation of nssm-install.ps1 is also covered"
  - "Invoke-Nssm helper uses splatted @args + exit 1 on non-zero $LASTEXITCODE -- minimal surface, covers every install/set call site with a one-token rename"
  - "260525-r3d's three scoped Continue blocks NOT wrapped in Invoke-Nssm -- those probes intentionally tolerate non-zero exits (nssm status on a missing service, nssm stop on a non-running service)"
  - "Bare nssm remove on line 129 left unguarded -- a real remove failure SHOULD abort the script (matches r3d's intent)"
metrics:
  duration_minutes: 5
  task_count: 2
  files_changed: 2
  completed: "2026-05-25"
requirements: [OPS-03, OPS-04]
---

# Quick 260525-rso: Fix Silent Service-Install Failure (Elevation + NSSM Exit-Code Gates) Summary

Two-task fix that adds an Administrator pre-check to both PowerShell entry points and gates every `nssm install`/`nssm set` call on `$LASTEXITCODE` via a new `Invoke-Nssm` helper, eliminating the failure mode where a non-elevated shell produced ten `Access is denied.` lines and still printed `[ok] Service CaseCalendar installed (not yet started)`.

## Objective

Stop the silent "false success" path on the `scripts\setup.ps1` -> `scripts\nssm-install.ps1` chain when run without Administrator rights. The wrapper must abort loudly with an actionable error, never report success on a failed install, and preserve every byte of the 260525-r3d ErrorActionPreference scoping fix.

## Tasks Completed

### Task 1: Add elevation check + Invoke-Nssm helper + gate every install/set call in nssm-install.ps1

**Files modified:** `scripts/nssm-install.ps1`
**Commit:** `4842570`

Three additive edits:

1. **Invoke-Nssm helper** inserted after `$ErrorActionPreference = "Stop"` and before pre-flight check 1. The helper invokes `nssm @args` and calls `exit 1` on any non-zero `$LASTEXITCODE`.
2. **Pre-flight check 3 (elevation)** inserted between the NSSM-on-PATH check and the build-artifact check. Uses the standard PS 5.1-compatible `WindowsPrincipal.IsInRole(WindowsBuiltInRole::Administrator)` pattern. The build-artifact check was renumbered to pre-flight 4. Error message includes the literal phrase "Right-click PowerShell or Windows Terminal, choose 'Run as Administrator', then re-run this script." (ASCII apostrophes only.)
3. **All 11 nssm install/set call sites** converted to `Invoke-Nssm` (1 install + 9 unconditional set + 1 conditional set inside the `if ($LogonUser -ne "")` block).

### Task 2: Add elevation pre-check to setup.ps1 Step 7 (inside -SkipService bypass, before LogonUser prompt)

**Files modified:** `scripts/setup.ps1`
**Commit:** `4de23f9`

Single insertion of a five-line elevation check inside the `if (-not $SkipService)` block (Step 7), placed after `Write-Step "NSSM service install"` (so the user gets the breadcrumb of which step is failing) and before the `if ($LogonUser -eq "")` interactive prompt (so a non-elevated user never wastes time entering a password). The error message names `-SkipService` as the escape hatch.

## Verification

All gates from the plan's `<verify>` blocks executed against the final on-disk state:

| Gate | Expected | Actual | Result |
|------|----------|--------|--------|
| ASCII-only across both files | no match | no match | PASS |
| Elevation check in nssm-install.ps1 | >=1 | 1 | PASS |
| Elevation check in setup.ps1 | >=1 | 1 | PASS |
| Invoke-Nssm occurrences (1 def + 11 calls) | 12 | 12 | PASS |
| Unguarded `nssm install\|set` outside helper | 0 | 0 | PASS |
| r3d scoped `Continue` blocks | >=3 | 4 (1 comment + 3 scopes) | PASS |
| r3d `prevEAP` restorations | >=3 | 3 | PASS |
| Bare `nssm remove $ServiceName confirm` present | yes | yes (line 129) | PASS |
| Pre-flight checks 1-4 present and in order | yes | yes (lines 35, 48, 56, 72) | PASS |
| setup.ps1 elevation block AFTER `Write-Step` AND BEFORE `LogonUser` prompt | yes | step=304, elev=306, prompt=310 | PASS |
| setup.ps1 elevation block INSIDE `if (-not $SkipService)` | yes | open=303, elev=306, close=340 | PASS |
| setup.ps1 post-install `[ok] Service ... installed` line unchanged | yes | yes | PASS |
| pwsh parse-check (nssm-install.ps1) | OK or SKIP | SKIP (pwsh not on WSL) | DEFERRED |
| pwsh parse-check (setup.ps1) | OK or SKIP | SKIP (pwsh not on WSL) | DEFERRED |

End-to-end Windows verification (run from a non-elevated shell, then re-run from an Administrator shell) is the user's responsibility post-merge, per phase constraints.

## 260525-r3d Preserved Regions

Visually confirmed byte-identical to commit f740423 (only line numbers shifted by the 11-line helper + 15-line elevation insertion above them):

- **nssm status existence probe** (now lines 95-101): scoped `ErrorActionPreference = "Continue"` with try/finally restoring `$prevEAP`.
- **nssm stop probe** (now lines 106-112): same pattern.
- **Polling loop waiting for SERVICE_STOPPED** (now lines 116-127): same pattern.
- **Bare `nssm remove $ServiceName confirm | Out-Null`** (now line 129): intentionally unwrapped -- a real remove failure SHOULD abort the script, per r3d's design.

The new Invoke-Nssm helper is NOT applied to any of the four r3d call sites.

## Deviations from Plan

None - plan executed exactly as written. All hard constraints honored:

- ASCII-only across both files (regression guard for commits 722be17 and 36af4d6).
- 260525-r3d's three scoped Continue blocks and the bare nssm remove untouched.
- No edits to setup.ps1 Steps 1-6 or Steps 8-9.
- No edits to the `[ok] Service ... installed (not yet started)` success line on setup.ps1 (its meaning is now correct rather than misleading, with no change to the literal string).
- No edits to the "Start CaseCalendar now?" branch.
- Standard PS 5.1-compatible `WindowsPrincipal/WindowsBuiltInRole` API used (no new privilege surface).

## Self-Check: PASSED

- `[FOUND]` scripts/nssm-install.ps1 (modified, 37 insertions / 12 deletions)
- `[FOUND]` scripts/setup.ps1 (modified, 5 insertions)
- `[FOUND]` commit `4842570` (Task 1) in `git log --oneline`
- `[FOUND]` commit `4de23f9` (Task 2) in `git log --oneline`
- `[FOUND]` `.planning/quick/260525-rso-fix-silent-service-install-failure-add-a/260525-rso-SUMMARY.md` (this file)
- All 13 automated verification gates listed in the table above evaluated PASS or DEFERRED (DEFERRED only where pwsh is unavailable in the WSL sandbox; the same gates will run on the user's Windows host on first invocation).
