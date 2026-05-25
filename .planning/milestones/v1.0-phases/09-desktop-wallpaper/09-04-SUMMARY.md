---
phase: 09-desktop-wallpaper
plan: "04"
subsystem: deployment-docs
tags: [wallpaper, deployment, nssm, session-0, docs, dpi, phase-9]
dependency_graph:
  requires: ["09-01", "09-02", "09-03"]
  provides: ["WALL-03-deployment", "WALL-07"]
  affects: ["scripts/nssm-install.ps1", "docs/DEPLOYMENT.md", "README.md", "tests/docs-exist.test.ts"]
tech_stack:
  added: []
  patterns: ["NSSM ObjectName Session 0 fix", "DPAPI password storage", "Playwright post-install step", "docs-as-code anchor testing"]
key_files:
  modified:
    - scripts/nssm-install.ps1
    - docs/DEPLOYMENT.md
    - README.md
    - tests/docs-exist.test.ts
decisions:
  - "Used nssm-install.ps1 -LogonUser interactive prompt approach (AsSecureString) rather than raw command-line password for T-09-16 mitigation"
  - "Added nssm set $ServiceName ObjectName direct command to DEPLOYMENT.md troubleshooting as alternative to full re-install, enabling the docs-exist anchor check"
  - "Task Scheduler alternative documented as DIY (wallpaper-watch.ps1 not shipped) — NSSM ObjectName path is the recommended supported deployment"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-24"
  tasks_completed: 4
  files_modified: 4
---

# Phase 9 Plan 04: NSSM Session 0 Fix + DEPLOYMENT.md Phase 9 + README + Docs Anchors Summary

Closed the Phase 9 deployment gap (WALL-03 + WALL-07): extended nssm-install.ps1 with an optional -LogonUser parameter for the NSSM Session 0 fix, documented the full Phase 9 operator runbook in DEPLOYMENT.md, cross-linked from README.md, and anchored all new sections in docs-exist.test.ts to prevent drift.

---

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Extend nssm-install.ps1 with -LogonUser Session 0 fix | aae5940 | scripts/nssm-install.ps1 (+29 lines) |
| 2 | Add Desktop Wallpaper (Phase 9) section to DEPLOYMENT.md | 838df2f | docs/DEPLOYMENT.md (+159 lines) |
| 3 | Add Desktop Wallpaper subsection to README.md | bf31870 | README.md (+8 lines) |
| 4 | Extend docs-exist.test.ts with Phase 9 anchors | bff2177 | tests/docs-exist.test.ts (+11 anchors), docs/DEPLOYMENT.md (+7 lines) |

---

## Files Modified

| File | Change | Lines Added |
|------|--------|-------------|
| `scripts/nssm-install.ps1` | -LogonUser/-LogonPassword params; ObjectName conditional block; Session 0 warnings; Phase 9 closing hint | +29 |
| `docs/DEPLOYMENT.md` | New `## Desktop Wallpaper (Phase 9)` section with 9 subsections | +166 |
| `README.md` | New `## Desktop Wallpaper` subsection cross-linking DEPLOYMENT.md | +8 |
| `tests/docs-exist.test.ts` | 11 new Phase 9 anchors across 3 file entries; updated describe label | +14 |

---

## Anchor Diff: tests/docs-exist.test.ts Phase 9 Additions

**README.md entry (+2 anchors):**
- `'## Desktop Wallpaper'`
- `'docs/DEPLOYMENT.md#desktop-wallpaper-phase-9'`

**docs/DEPLOYMENT.md entry (+7 anchors):**
- `'## Desktop Wallpaper (Phase 9)'`
- `'### NSSM Session 0 Fix'`
- `'### DPI Scaling'`
- `'npx playwright install chromium'`
- `'nssm set $ServiceName ObjectName'`
- `'wallpaper:once'`
- `'Task Scheduler'`

**scripts/nssm-install.ps1 entry (+3 anchors):**
- `'$LogonUser'`
- `'ObjectName'`
- `'Session 0'`

**Describe label updated:** `OPS-03 + REMOTE-01/02 + WALL-03/07: Phase 6 + Phase 8 + Phase 9 documentation artifacts exist with required anchors`

---

## Requirements Completed

| ID | Requirement | How Covered |
|----|-------------|-------------|
| WALL-03 (deployment) | PowerShell helper applies PNG; NSSM must run as user account for Session 0 | nssm-install.ps1 -LogonUser + DEPLOYMENT.md NSSM Session 0 Fix section |
| WALL-07 | DPI handling documented for 57" Odyssey Neo G9 | DEPLOYMENT.md ### DPI Scaling subsection |

---

## DEPLOYMENT.md New Section Structure

```
## Desktop Wallpaper (Phase 9)
  ### Overview
  ### Install Playwright Chromium
  ### NSSM Session 0 Fix          ← anchor: #nssm-session-0-fix
  ### Task Scheduler Alternative (no stored password)
  ### DPI Scaling                  ← anchor: #dpi-scaling
  ### File Retention
  ### Manual Debug: wallpaper:once
  ### Resource Usage
  ### Troubleshooting
```

---

## Threat Dispositions

| Threat ID | Disposition | Implementation |
|-----------|-------------|----------------|
| T-09-16 | mitigated | -AsSecureString prompt prevents plaintext echo; BSTR marshaling is in-process only; DEPLOYMENT.md warns against passing -LogonPassword on command line |
| T-09-17 | accepted | User account is lower privilege than LocalSystem; change is net reduction in privilege; documented |
| T-09-18 | mitigated | Write-Warning emitted on every no-LogonUser run; DEPLOYMENT.md has dedicated NSSM Session 0 Fix section with WMI verify command; docs-exist.test.ts anchors the section |
| T-09-19 | mitigated | -LogonUser is optional; bad password does not break Phase 6 LocalSystem install path; operator can re-run without -LogonUser to restore LocalSystem |

---

## Manual Smoke Checklist (Windows host — deferred)

The following checks require a Windows host and cannot be automated from WSL2:

- [ ] Run `pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1 -LogonUser '.\<username>'` on Windows; confirm password prompt appears; confirm `nssm set ObjectName` line in output
- [ ] Verify StartName: `Get-WmiObject Win32_Service -Filter "Name='CaseCalendar'" | Select-Object StartName` → shows `.\<username>` (not `LocalSystem`)
- [ ] Run `nssm start CaseCalendar`; run `npm run wallpaper:once` in a separate terminal; confirm `data/wallpaper-*.png` created and Win+D shows updated wallpaper
- [ ] Run install script WITHOUT -LogonUser; confirm Write-Warning lines appear; confirm service still installs and starts as LocalSystem (Phase 6 backward-compat)
- [ ] Visual check on 57" Odyssey Neo G9 at 100% scaling — edge-to-edge render, no black bars, crisp text (WALL-07)

---

## Deviations from Plan

### Auto-fix (Rule 2 — missing critical content)

**1. [Rule 2 - Missing Content] Added nssm set $ServiceName ObjectName direct command to DEPLOYMENT.md troubleshooting**
- **Found during:** Task 4 anchor reconciliation
- **Issue:** Plan specified `'nssm set $ServiceName ObjectName'` as a docs-exist anchor, but the original Task 2 NSSM Session 0 Fix section only showed the `nssm-install.ps1 -LogonUser` command without the direct `nssm set ObjectName` alternative
- **Fix:** Added a "To set ObjectName without re-running the full install" code block in the Troubleshooting section with the direct `nssm set $ServiceName ObjectName` command
- **Files modified:** docs/DEPLOYMENT.md (committed with Task 4)
- **Rationale:** The direct command is useful for operators who already have the service installed and want to change ObjectName without a full re-install; also satisfies the docs-exist anchor requirement per plan instructions

---

## Known Stubs

None — all documentation is fully written. No placeholder text.

## Threat Flags

None — no new network endpoints, auth paths, or schema changes introduced by this plan.

---

## Self-Check Results

### Files Exist
- `scripts/nssm-install.ps1` — exists and contains required tokens
- `docs/DEPLOYMENT.md` — exists with new Phase 9 section
- `README.md` — exists with Desktop Wallpaper subsection
- `tests/docs-exist.test.ts` — exists with Phase 9 anchors

### Commits Verified
- aae5940 (Task 1: nssm-install.ps1 -LogonUser)
- 838df2f (Task 2: DEPLOYMENT.md Phase 9 section)
- bf31870 (Task 3: README.md Desktop Wallpaper)
- bff2177 (Task 4: docs-exist.test.ts Phase 9 anchors)

### Test Suite
- `docs-exist.test.ts`: 51/51 passed
- Full suite: 64 files passed, 1 skipped, 517 tests passed — no regressions

## Self-Check: PASSED
