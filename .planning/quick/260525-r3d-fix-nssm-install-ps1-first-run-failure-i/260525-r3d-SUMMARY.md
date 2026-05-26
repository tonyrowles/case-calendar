---
phase: quick-260525-r3d
plan: 01
subsystem: ops/windows-service-installer
tags: [bug-fix, powershell, nssm, windows, idempotency, error-handling]
dependency-graph:
  requires: []
  provides:
    - "Idempotent NSSM installer that no longer crashes on first run (clean Windows machine, no CaseCalendar service registered)"
  affects:
    - scripts/nssm-install.ps1
tech-stack:
  added: []
  patterns:
    - "Scoped ErrorActionPreference relaxation via try/finally for native-command probes that legitimately exit non-zero"
    - "stderr-into-success-stream redirection (2>&1) as belt-and-suspenders against PS 5.1 NativeCommandError elevation"
key-files:
  created: []
  modified:
    - scripts/nssm-install.ps1
decisions:
  - "Use scoped try/finally relaxation (3 sites) rather than a global ErrorActionPreference change, so every nssm install / nssm set call later in the script remains under strict Stop policy."
  - "Wrap the polling while-loop in a single relaxation block rather than per-iteration -- identical semantics, cheaper, and the loop body has no non-probe commands that need strict handling."
  - "Leave the final `nssm remove $ServiceName confirm` unwrapped -- a real remove failure SHOULD abort the script, because reinstall over a half-removed service is unsafe."
  - "Apply 2>&1 stderr-merge as a second line of defense in addition to the policy relaxation. Either alone fixes the symptom on the canonical path, but together they make the probe robust against any future PS 5.1 behavior where stderr-as-error-record fires under non-Stop policies too."
metrics:
  duration_minutes: 1
  task_count: 1
  files_modified_count: 1
  completed: 2026-05-26
---

# Quick Task 260525-r3d: Fix nssm-install.ps1 First-Run Failure Summary

**One-liner:** Scoped `$ErrorActionPreference = "Continue"` + `2>&1` redirection around the three nssm probe calls in `scripts/nssm-install.ps1` so a missing CaseCalendar service no longer terminates the script via PS 5.1 NativeCommandError elevation.

## What Was Done

A single minimal, surgical edit to the "Idempotent remove" block of `scripts/nssm-install.ps1`:

**Before (original lines 55-73):** a bare `nssm status $ServiceName 2>$null | Out-Null` followed by `if ($LASTEXITCODE -eq 0) { ... }`. Under `Set-StrictMode -Version Latest` + `$ErrorActionPreference = "Stop"`, PS 5.1 sees `nssm`'s "Can't open service!" stderr (printed when the service does not yet exist) and elevates it to a terminating `NativeCommandError`, killing the script before the if-block can decide "service absent → just install".

**After (now lines 55-105):** the same logic, but with three scoped `try { $ErrorActionPreference = "Continue"; ... } finally { $ErrorActionPreference = $prevEAP }` wrappers, each applied to one of the nssm probe call sites:

1. The existence-probe `nssm status` call (captures result into a `$serviceExists` boolean).
2. The `nssm stop $ServiceName confirm` call (also writes stderr in transient SCM states).
3. The polling `while` loop that re-runs `nssm status` waiting for SERVICE_STOPPED.

The final `nssm remove $ServiceName confirm | Out-Null` is deliberately left under the strict Stop policy because a real remove failure must abort the script -- reinstalling over a half-removed service is unsafe.

All three relaxed nssm calls also use `2>&1` (merge stderr into the success stream) as a belt-and-suspenders defense: PS 5.1's NativeCommandError-from-stderr code path is bypassed both by the policy relaxation AND by the redirection.

## Files Modified

| File | Region (before) | Region (after) | Reason |
|------|-----------------|----------------|--------|
| `scripts/nssm-install.ps1` | lines 55-73 (19 lines) | lines 55-105 (51 lines) | Replace bare nssm probe with three scoped ErrorActionPreference=Continue / try-finally blocks; add an explanatory comment block describing the PS 5.1 NativeCommandError root cause; gate the stop+remove block on `$serviceExists` instead of bare `$LASTEXITCODE`; switch `2>$null` to `2>&1` on the three relaxed calls. |

Net diff: +41 / -9 (one file, one commit).

Lines 1-54 (header, params, strict mode, three pre-flight checks) and lines 75-end (install block, ObjectName, instructions) are untouched.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| Task 1 | f740423 | fix(quick-260525-r3d): scope ErrorActionPreference around nssm probe to fix first-run failure |

## Verification Gates (Automated)

Ran from repo root after the edit, before the commit:

| Gate | Command | Result |
|------|---------|--------|
| 1. ASCII-only | `grep -P '[^\x00-\x7F]' scripts/nssm-install.ps1` | `OK: ASCII only` (zero non-ASCII chars; regression guard for commit 722be17 holds) |
| 2. Scoped-relaxation present | `grep -c 'ErrorActionPreference = "Continue"' scripts/nssm-install.ps1` | `4` (>= 3 required; 3 code occurrences + 1 in the explanatory comment) |
| 3. Restore-via-finally | `grep -cE '\$ErrorActionPreference\s*=\s*\$prevEAP'` | `3` (one per try/finally, as required) |
| 4a. `$serviceExists` gate | `grep -n 'if (\$serviceExists)'` | `79:if ($serviceExists) {` (exactly one match in the idempotent-remove region) |
| 4b. Bare `$LASTEXITCODE` gate removed | `grep -nE 'if\s*\(\s*\$LASTEXITCODE\s*-eq\s*0\s*\)'` | `OK: zero matches` |
| 5a. `2>&1` on relaxed calls | `grep -cE 'nssm (status\|stop) \$ServiceName.*2>&1'` | `3` (>= 3 required) |
| 5b. No remaining `2>$null` | `grep -nE 'nssm (status\|stop) \$ServiceName.*2>\$null'` | `OK: zero matches` |
| 6. pwsh parse-check | `command -v pwsh && pwsh -NoProfile -Command "[Parser]::ParseFile(...)"` | `SKIP: pwsh not installed (parse-check deferred to user's Windows host)` -- this is a Linux WSL development machine with no PowerShell available |

All five mandatory gates pass. Parse-check skipped per plan's explicit fallback ("deferred to user's Windows host").

## Visual Diff Check

Confirmed via `git diff scripts/nssm-install.ps1`:

- Only the idempotent-remove region was touched.
- The strict-mode header (`Set-StrictMode -Version Latest` / `$ErrorActionPreference = "Stop"` on lines 22-23) is byte-identical.
- The install block (`nssm install` / `nssm set` / `New-Item` / ObjectName / Write-Host instructions) is byte-identical.
- All three try/finally blocks restore `$ErrorActionPreference` to the captured `$prevEAP`.
- No em-dashes (U+2014), en-dashes (U+2013), smart quotes (U+2018/U+2019/U+201C/U+201D), or any non-ASCII characters were introduced.

## Deviations from Plan

None. The plan's "Concrete shape" snippets were applied literally with one minor enhancement: a multi-line explanatory comment block was added immediately above the new code, explaining the PS 5.1 NativeCommandError root cause inline. This serves as documentation for future readers (and future LLMs) to understand why the strict-mode posture is intentionally relaxed in this one region. The comment is ASCII-only and does not affect script behavior. (This is a documentation addition, not a structural deviation from the plan's prescribed code shape.)

## Self-Check

Files verified to exist:
- `scripts/nssm-install.ps1` (modified)
- `.planning/quick/260525-r3d-fix-nssm-install-ps1-first-run-failure-i/260525-r3d-SUMMARY.md` (this file, written by Write tool)

Commit verified to exist:
- `f740423` confirmed in `git log --oneline -3`.

## Self-Check: PASSED

## User Verification Required on Windows

This is a Windows-only script edited from a Linux WSL host with no PowerShell available. End-to-end behavior verification CANNOT happen on this machine. The user must run the following two scenarios on the target Windows machine after this branch is merged to confirm the fix actually solves the reported issue:

### Scenario A: Fresh install (the originally broken path)

On a Windows machine where the CaseCalendar service is NOT yet registered:

```powershell
pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1
```

(or `powershell.exe -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1` if testing under Windows PowerShell 5.1 -- the shell where the bug was originally hit).

Expected behavior:
- No `NativeCommandError` and no `nssm : Can't open service!` followed by `NSSM install failed.`
- The script reaches `"$ServiceName installed but NOT started."` and exits cleanly.
- The CaseCalendar service appears in `nssm status CaseCalendar` (returns SERVICE_STOPPED until `nssm start CaseCalendar` is run).

### Scenario B: Re-install over existing service (idempotency preservation)

Immediately after Scenario A succeeds, run the same command a second time on the same machine (CaseCalendar service NOW exists, possibly running):

```powershell
pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1
```

Expected behavior:
- Script prints `"Stopping existing CaseCalendar service..."`.
- The polling loop runs (silently) and waits up to 30 seconds for SERVICE_STOPPED.
- `nssm remove CaseCalendar confirm` succeeds; the script proceeds to reinstall.
- Final state: clean reinstall with all NSSM settings re-applied; script exits cleanly.

Once both scenarios pass on Windows, the fix is shipped. If either fails, the failure mode will indicate which probe site still has unhandled stderr/exit-code behavior; the same scoped-relaxation pattern can be applied to additional call sites if needed.

## Known Stubs

None.

## Threat Flags

None. The change reduces script termination risk on a known-safe code path (existence probe of a Windows service via NSSM CLI). It does NOT introduce new network endpoints, new auth surface, new file-access patterns, or new trust boundaries. The relaxation is bounded by try/finally to three call sites and restored before every install/set call.
