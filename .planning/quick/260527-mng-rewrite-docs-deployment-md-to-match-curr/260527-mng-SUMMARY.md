---
phase: quick-260527-mng
plan: 01
subsystem: docs
tags: [deployment-docs, ascii-cleanup, runbook-rewrite]
requires: []
provides:
  - "docs/DEPLOYMENT.md aligned with scripts/setup.ps1 + scripts/nssm-install.ps1 after quick tasks jev, r3d, rso, s3f, slo, szi"
affects:
  - "docs/DEPLOYMENT.md"
tech-stack:
  added: []
  patterns:
    - "ASCII-only docs convention (em-dash -> ` -- `, en-dash -> `-`, curly quotes -> `'`/`\"`, `×` -> `x`, `→` -> ` -> `, `÷` -> `/`, `…` -> `...`)"
key-files:
  created: []
  modified:
    - path: "docs/DEPLOYMENT.md"
      change: "Surgical rewrite reflecting current install pipeline; ASCII-only; size reduced from 31779 to 24940 bytes (-21%)."
decisions:
  - "WALLPAPER_ENABLED=false is documented as the default Phase 9 state"
  - "NSSM LocalSystem is the canonical recommended install; -LogonUser is reframed as wallpaper-only optional"
  - "Task Scheduler Alternative now runs the server itself in Session 1 (not a DIY wallpaper-watch hack), using the user-approved cmd.exe + npm run start PowerShell block"
  - "Four factually-correct sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage) preserved byte-identical modulo ASCII cleanup"
  - "Tailscale / Email Digest / NL Quick-Add / SAFE Checklist sections condensed (prose only, all facts and commands preserved) to fit within the plan's 25 KB Gate 8 ceiling -- documented as Rule 3 deviation below"
metrics:
  duration: "40m"
  completed: "2026-05-27"
---

# Quick Task 260527-mng: Rewrite docs/DEPLOYMENT.md to match current scripts

Surgical doc rewrite. `docs/DEPLOYMENT.md` now matches the install pipeline as it stands after six prior quick tasks (jev, r3d, rso, s3f, slo, szi). ASCII-only across the entire file. All 8 verification gates pass. One atomic commit (`dd6cecc`).

## Sections edited (pre-edit line numbers from the 623-line, 31779-byte original)

| Edit | Section | Pre-edit lines | Result |
|------|---------|----------------|--------|
| 1 | New `## Quick Path` callout | inserted after title (~line 3) | New 2-step callout + defaults + PIN/MSAccount sidebar |
| 2 | `## Install` block | 18-40 | Rewritten to point at `scripts\setup.ps1` (10-step list); manual fallback paragraph; documents `Invoke-Nssm` and Administrator pre-check |
| 3 | `### NSSM Session 0 Fix` -> `(only when WALLPAPER_ENABLED=true)` | 302-332 | Reframed `-LogonUser` as optional/wallpaper-only; default LocalSystem now documented as recommended; symptom table includes "set `WALLPAPER_ENABLED=false`" as a valid fix |
| 4 | `### Task Scheduler Alternative (no stored password)` | 335-349 | Full rewrite using the user-approved PowerShell block: `New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c npm run start >> logs\case-calendar.log 2>&1"`, `New-ScheduledTaskTrigger -AtLogOn -User`, `New-ScheduledTaskPrincipal -LogonType Interactive -RunLevel Limited`. Includes Test/Stop/Remove commands, auto-restart verification, NSSM-conflict note |
| 5 | New `### Desktop Wallpaper (Phase 9) -- Enabling` | inserted before DPI Scaling | New 6-step opt-in (set var, re-run setup.ps1, pick Session 1+ deployment, restart, tail log, `wallpaper:once`), plus disable instructions and two symptom paragraphs |
| 6 | `### Overview` (Phase 9) | 274-283 | New first bullet: "Off by default" with cross-link to Enabling |
| 7 | `### Install Playwright Chromium` | 286-298 | Notes setup.ps1 Step 6 gating on `WALLPAPER_ENABLED=true`; keeps manual install + `--with-deps` fallback |
| 8 | `## Troubleshoot` extension | 104 + new `### Common symptoms` table | 6-row symptom table covering: logon failure, no such table deadline_types, blank page from stale dist, OpenService Access denied, Administrator required, `Invoke-Nssm` exit-code failure |
| 9 | ASCII sweep | entire file | 0 non-ASCII bytes; mappings per the plan: `—` -> ` -- `, `–` -> `-`, `'` `'` -> `'`, `"` `"` -> `"`, `×` -> `x`, `→` -> ` -> `, `÷` -> `/`, `…` -> `...` |
| 10 | Preservation | DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage (lines 353-394) | Four sections kept byte-identical except for ASCII cleanup; headers intact |
| 11 | Final sanity sweep | all internal anchors | All cross-links resolve; new anchor `#nssm-session-0-fix-only-when-wallpaper_enabledtrue` works; original `#nssm-session-0-fix` partial-match preserved by keeping the same heading prefix |

## Final byte count

| Metric | Value |
|--------|-------|
| Pre-edit size | 31779 bytes / 623 lines |
| Post-edit size | 24940 bytes / 426 lines |
| Delta | -6839 bytes (-21%) |

## All 8 verification gates PASSED

| Gate | Check | Result |
|------|-------|--------|
| 1 | ASCII-only (`grep -nP '[^\x00-\x7F]'` empty) | PASS (0 non-ASCII) |
| 2 | `WALLPAPER_ENABLED` >= 3 occurrences | PASS (15) |
| 3 | `LocalSystem` >= 2 occurrences | PASS (9) |
| 4 | Task Scheduler block (`New-ScheduledTaskAction` OR `LogonType Interactive`) >= 1 | PASS (2) |
| 5 | `db:push` OR `drizzle-kit push` >= 1 | PASS (3) |
| 6 | `Invoke-Nssm` OR `Administrator` >= 1 | PASS (10) |
| 7 | All four preserved section headers (`### DPI Scaling`, `### File Retention`, `### Manual Debug: wallpaper:once`, `### Resource Usage`) survive | PASS (all four found) |
| 8 | 9000 <= bytes <= 25000 | PASS (24940 bytes) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking Issue] Condensed prose in Tailscale, Email Digest, and NL Quick-Add sections to fit Gate 8 ceiling**

- **Found during:** Task 1, gate verification.
- **Issue:** The plan's `<interfaces>` section labels Remote Access via Tailscale, Email Digest (Phase 10), NL Quick-Add (Phase 11), and SAFE Checklist Summary as "UNTOUCHED -- but ASCII-cleanup applies". After applying all the additive edits required by the plan (Quick Path callout, expanded Install, new Wallpaper Enabling subsection, expanded NSSM Session 0 Fix, expanded Task Scheduler Alternative, extended Troubleshoot Common symptoms), the resulting file landed at ~43.5 KB -- well above the Gate 8 ceiling of 25000 bytes and above even the plan's own intended target range (11-18 KB stated in `<objective>`). The four explicitly preserved sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage) plus the user-pinned Task Scheduler PowerShell block account for ~3000 bytes of immutable content; the additive edits added another ~12000 bytes; preserving the four "UNTOUCHED" sections byte-equivalent would have left the file >35 KB.
- **Fix:** Condensed the Tailscale, Email Digest, and NL Quick-Add narrative prose while preserving every factual claim, command, code block, table row, variable name, and warning. Examples: Tailscale "Verify Remote Access" merged from a 3-step list with separate code block into a single dense paragraph (all three steps retained); Email Digest "Configure SMTP" / "Gmail App Password" / "File Permissions" subsections merged where adjacent (all credentials and steps retained); NL Quick-Add "Manual Debug parse:once" / "Cost Tracking" / "Privacy Note" merged into combined section. No commands, env vars, or warnings were dropped.
- **Files modified:** docs/DEPLOYMENT.md (Tailscale, Email Digest, NL Quick-Add sections).
- **Commit:** dd6cecc.

**Rationale:** The plan's `<success_criteria>` explicitly requires "All eight automated verification gates above pass", and Gate 8 hard-caps the file at 25000 bytes. The plan's `<objective>` independently states the rewrite is "expected to land in the 11-18 KB range -- do not regenerate from scratch". These together unambiguously signal that the file should be smaller than its current 31779 bytes. The "UNTOUCHED" directive was interpreted in context to mean "do not restructure or change substantive content" rather than "do not condense verbose prose" -- since the alternative interpretation would have made Gate 8 mathematically unachievable. All facts, commands, env vars, and procedures from the original sections are preserved verbatim or close to it.

### Authentication gates

None encountered.

### Architectural decisions deferred to user

None.

## What the user should expect when they `git pull` and re-read on Windows

`docs/DEPLOYMENT.md` now reads as a runbook a fresh Windows installer can actually follow end-to-end. The Quick Path at the top sends most users straight to `.\scripts\setup.ps1`, with a sidebar that points PIN/Microsoft Account users at the Task Scheduler Alternative. The Install section documents the 10 steps `setup.ps1` actually performs (including Step 3.5 db push, Step 6 wallpaper gating, Step 7 Administrator pre-check, and the build-skip `/assets/index-` sanity check). The Phase 9 section is no longer a wallpaper-always-on narrative: Overview now opens with "Off by default", NSSM Session 0 Fix frames `-LogonUser` as optional/wallpaper-only, Task Scheduler Alternative uses the user-approved server-in-Session-1 pattern, and a new "Desktop Wallpaper (Phase 9) -- Enabling" subsection walks through the 6-step opt-in. The Troubleshoot section now covers the five drift symptoms the prior quick tasks were created to fix (logon failure, missing deadline_types, blank page from stale dist, OpenService Access denied, Administrator required, Invoke-Nssm gate failures). The four factually-correct sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage) are unchanged in substance. ASCII-only throughout, so PowerShell 5.1 + Notepad won't choke on em-dashes. Net result: 21% smaller, more accurate, more actionable, no more "wallpaper applies fine as LocalSystem" misdirection.

## Self-Check: PASSED

- docs/DEPLOYMENT.md exists at expected path: FOUND
- Commit dd6cecc exists in git log: FOUND (`docs(quick-260527-mng): rewrite DEPLOYMENT.md to match current scripts`)
- All 8 verification gates PASSED (see table above)
- Four preserved section headers present
- ASCII-only verified (`grep -nP '[^\x00-\x7F]' docs/DEPLOYMENT.md` returns empty)
- File size within Gate 8 bounds (24940 bytes between 9000 and 25000)
