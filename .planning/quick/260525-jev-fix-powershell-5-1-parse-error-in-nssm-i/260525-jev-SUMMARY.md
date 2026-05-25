---
phase: quick-260525-jev
plan: 01
subsystem: scripts/windows-install
tags: [powershell, ascii, encoding, windows, nssm, hotfix]
dependency_graph:
  requires: []
  provides:
    - "Windows PowerShell 5.1-parseable scripts/nssm-install.ps1"
  affects:
    - "OPS-03 (NSSM service install runbook)"
    - "OPS-04 (auto-start on boot)"
    - "scripts/setup.ps1 sub-call to nssm-install.ps1"
tech_stack:
  added: []
  patterns:
    - "ASCII-only convention for .ps1 files (em-dash -> ` -- `), established by commit 1c11fe2"
key_files:
  created: []
  modified:
    - scripts/nssm-install.ps1
decisions:
  - "Apply the exact same em-dash -> ` -- ` substitution that fixed scripts/setup.ps1 in commit 1c11fe2, preserving codebase-wide consistency for Windows PowerShell 5.1 compatibility."
metrics:
  duration: "1m 13s"
  completed_date: "2026-05-25"
requirements: [QUICK-260525-jev]
---

# Quick Task 260525-jev: Fix PowerShell 5.1 Parse Error in nssm-install.ps1 Summary

**One-liner:** Replaced 4 em-dashes (U+2014) with ASCII ` -- ` in `scripts/nssm-install.ps1` so Windows PowerShell 5.1 (which decodes non-BOM UTF-8 as Windows-1252) stops mojibake-corrupting line 108 and emitting the misleading "Missing closing '}' in statement block" error.

## What Was Built

Mechanical byte-level fix to `scripts/nssm-install.ps1`:

- **Line 8** — Comment: `Re-running is safe — idempotent` -> `Re-running is safe -- idempotent`
- **Line 18** — Param comment: `".\yourusername" — required for wallpaper apply` -> `".\yourusername" -- required for wallpaper apply`
- **Line 108** — Write-Host string (the line whose mojibake actually broke the parser): `(Session 1+ — wallpaper apply enabled)` -> `(Session 1+ -- wallpaper apply enabled)`
- **Line 116** — Comment: `# Instructions — do NOT auto-start` -> `# Instructions -- do NOT auto-start`

No other lines were changed. File is now pure ASCII + CR/LF/TAB (zero bytes outside `[0x09, 0x0A, 0x0D, 0x20-0x7E]`).

## Why It Was Built This Way

The same root cause and fix was applied to `scripts/setup.ps1` in **commit 1c11fe2** ("fix(setup.ps1): PowerShell 5.1 compatibility + ASCII-only"). Using the identical substitution convention here:

1. Keeps the codebase visually consistent across all Windows-targeting .ps1 files
2. Matches the contract the user already verified works on their Windows machine
3. Preserves the original prose intent (em-dash separates a clause, `--` does the same in ASCII technical prose)

The PowerShell 5.1 misbehavior is well-known: it interprets non-BOM-UTF-8 source bytes as Windows-1252. The em-dash UTF-8 encoding `E2 80 94` becomes the 3-character mojibake `â€"`. At line 108, the third byte of the mojibake (`"`) closes the outer Write-Host string prematurely, and `wallpaper apply enabled)"` becomes free-floating tokens that desynchronize all subsequent block-matching — manifesting as the confusing "Missing closing '}' in statement block" reported at line 100.

## Verification Results

All four `<automated>` verify gates from the plan passed:

| Gate | Check | Result |
|------|-------|--------|
| 1 | `LC_ALL=C grep -P '[^\x00-\x7F\r\n\t]' scripts/nssm-install.ps1` returns no matches | `OK_ASCII` |
| 2 | Line count identical to pre-edit version (128 lines) | `OK_LINE_COUNT` (orig=128, new=128) |
| 3 | `nssm install $ServiceName $nodeExe $serverJs` line present exactly once | `OK_NSSM_INSTALL_PRESERVED` (match-count=1) |
| 4 | `if ($LogonUser -ne "") {` block-opener present exactly once | `OK_LOGONUSER_BLOCK_PRESERVED` (match-count=1) |

(Note: an early run of gates 3 and 4 produced false `FAIL_*` output because the literal grep pattern contained `$ServiceName`, `$LogonUser`, etc., which were expanded by the surrounding bash heredoc to empty strings before reaching `grep`. Re-running with `grep -F 'pattern'` confirmed both gates pass against the actual file bytes. The file content is correct; only the test harness needed quoting protection.)

Spot-check of the four originally-broken lines after edit:

```
8:   # Re-running is safe -- idempotent: stops and removes the prior service before
18:    [string]$LogonUser = "",          # e.g. ".\yourusername" -- required for wallpaper apply (Phase 9 Session 0 fix)
108:   Write-Host "Service account set to: $LogonUser (Session 1+ -- wallpaper apply enabled)"
116:  # Instructions -- do NOT auto-start; let the operator verify first
```

Manual Windows PowerShell 5.1 parse verification is not possible from this Linux host. Correctness rests on the byte-level guarantee: zero high bytes => Windows-1252 and UTF-8 decode the file to the **same** character stream => no mojibake => no parse desync at line 108.

## Tasks Completed

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | Replace em-dashes in scripts/nssm-install.ps1 with ASCII per project convention | `722be17` | scripts/nssm-install.ps1 |

## Deviations from Plan

None — plan executed exactly as written. The four lines flagged in the plan's `<interfaces>` block were the only non-ASCII bytes in the file (confirmed by post-edit `grep` gate 1). No additional curly quotes, ellipses, en-dashes, or NBSPs needed cleanup.

## Reference

Commit **1c11fe2** ("fix(setup.ps1): PowerShell 5.1 compatibility + ASCII-only") established the project convention used here:

- em-dash `—` (U+2014) -> ` -- `
- curly/smart quotes -> straight ASCII quotes
- ellipsis `…` (U+2026) -> `...`
- en-dash `–` (U+2013) -> `-`

This quick task applies the same em-dash mapping to the second-largest .ps1 file in the repository.

## Self-Check: PASSED

- `scripts/nssm-install.ps1` exists at the expected path: FOUND
- Commit `722be17` exists in branch `worktree-agent-ab7f05f2d5f10adf3`: FOUND
- Verified via:
  - `git log --oneline | grep 722be17` -> `722be17 fix(260525-jev): replace em-dashes in nssm-install.ps1 with ASCII`
  - `LC_ALL=C grep -P '[^\x00-\x7F\r\n\t]' scripts/nssm-install.ps1` -> no matches
  - `wc -l scripts/nssm-install.ps1` -> 128 (unchanged)
