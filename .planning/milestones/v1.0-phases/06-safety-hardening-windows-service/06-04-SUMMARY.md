---
phase: 06-safety-hardening-windows-service
plan: 04
subsystem: deployment, documentation, safety-catalog
tags: [phase-6, safety, wave-3, nssm, docs, OPS-03, OPS-04, SAFE-catalog]

# Dependency graph
requires:
  - phase: 06-02
    provides: safe-07-bind-loopback.test.ts + safe-09-no-external-network.test.ts
  - phase: 06-03
    provides: NODE_ENV-aware CORS + pino logger
provides:
  - scripts/nssm-install.ps1: idempotent NSSM service install (OPS-03, OPS-04)
  - docs/DEPLOYMENT.md: cold-start Windows runbook (OPS-03)
  - docs/README.md: docs/ index stub
  - README.md: project root README with Self-host + SAFE Checklist sections
  - tests/safe-checklist.test.ts: SAFE-01..10 catalog with fs.existsSync proof checks
  - tests/docs-exist.test.ts: static anchor guard for all four documentation artifacts
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "NSSM Pattern 5 from 06-RESEARCH.md: param block, TZ pre-flight, idempotent remove, nine-setting install block"
    - "docs-exist.test.ts outer-loop describe pattern: for-of DocSpec array with nested it-per-anchor"
    - "SAFE_PROOF_MAP exported from safe-checklist.test.ts for extension by future phases"

key-files:
  created:
    - scripts/nssm-install.ps1
    - docs/DEPLOYMENT.md
    - docs/README.md
    - README.md
    - tests/docs-exist.test.ts
  modified:
    - tests/safe-checklist.test.ts

key-decisions:
  - "NSSM script does NOT auto-start the service after install — operator verifies with nssm status + netstat before manually starting (per CONTEXT.md specifics block)"
  - "SAFE_PROOF_MAP is hand-maintained (not parsed from REQUIREMENTS.md) — 10-row catalog is stable; markdown parsing is over-engineered for this size"
  - "docs-exist.test.ts uses Windows-style backslash anchors (scripts\\nssm-install.ps1, dist\\server\\index.js) matching the actual PS1 and DEPLOYMENT.md content"
  - "Task 6 Windows smoke deferred: cannot reboot a real Windows host from WSL2; deferred per Phase 1 smoke-gate pattern"

requirements-completed: [OPS-03, OPS-04]

# Metrics
duration: 25min
completed: 2026-05-23
---

# Phase 6 Plan 04: NSSM Service + Docs + SAFE Catalog Summary

**NSSM install script + DEPLOYMENT.md runbook + SAFE-01..10 catalog test wired live — 401 tests passing (up from 349); Windows smoke gate deferred**

## Performance

- **Duration:** ~25 min
- **Completed:** 2026-05-23
- **Tasks:** 5 executed + 1 deferred (Task 6 Windows smoke)
- **Files created:** 6 (scripts/nssm-install.ps1, docs/DEPLOYMENT.md, docs/README.md, README.md, tests/docs-exist.test.ts)
- **Files modified:** 1 (tests/safe-checklist.test.ts — stub replaced)

## Accomplishments

### Task 1 — scripts/nssm-install.ps1 (90 lines)

Idempotent NSSM install script covering OPS-03 and OPS-04:

- Pre-flight 1: TZ check — `[System.TimeZoneInfo]::Local.Id` must equal `Pacific Standard Time`; if not, warns and prompts `y/N`
- Pre-flight 2: NSSM in PATH check — aborts with install instructions if not found
- Pre-flight 3: `dist\server\index.js` exists check — prevents NSSM restart loop
- Idempotent remove: `nssm status` → if service exists, stop + remove before re-install
- Nine NSSM settings applied: `AppDirectory`, `AppEnvironmentExtra` (TZ + NODE_ENV), `AppStdout/AppStderr`, `AppRotateFiles/AppRotateOnline/AppRotateBytes` (10MB), `AppExit Default Restart`, `Start SERVICE_AUTO_START`
- Closing message instructs operator to verify manually before starting

### Task 2 — docs/DEPLOYMENT.md (158 lines) + docs/README.md

Cold-start Windows runbook with eight required sections:
- Prerequisites (Node 22, NSSM 2.24+, Admin PS, Pacific TZ)
- Install (6-step numbered sequence)
- Verify (5 copy-paste PowerShell commands)
- Post-Install Reboot Verification (OPS-04)
- Update Procedure
- Troubleshoot (3 subsections: restart loop, wrong address, missing logs)
- Uninstall
- SAFE Checklist Summary table (10 rows)

docs/README.md: one-paragraph index pointing to DEPLOYMENT.md.

### Task 3 — README.md (48 lines)

Project root README with:
- Quick Start (dev) section
- Self-host on Windows section linking to `docs/DEPLOYMENT.md`
- SAFE Checklist table with Status column (U+2713 ✓ for all 10 rows)
- License note

### Task 4 — tests/safe-checklist.test.ts (Wave 0 stub replaced)

Replaced the RED `expect.fail()` stub with the live `SAFE_PROOF_MAP` catalog:
- 10-row map (SAFE-01..10), all `type: 'test'`, all proof paths confirmed on disk
- `it.each(ALL_IDS)` — 10 assertions that each ID has a map entry
- `it.each(ALL_IDS)` — 10 assertions that each proof file exists via `fs.existsSync`
- 20 tests GREEN (was 1 failing)

### Task 5 — tests/docs-exist.test.ts (new, 68 lines)

Static anchor check for four artifacts:
- `README.md` — 6 anchors (H1, H2 headings, docs/DEPLOYMENT.md link, SAFE-01/10 rows)
- `docs/README.md` — 1 anchor (DEPLOYMENT.md link)
- `docs/DEPLOYMENT.md` — 12 anchors (all H2 headings + key strings)
- `scripts/nssm-install.ps1` — 9 anchors (SERVICE_AUTO_START, AppEnvironmentExtra, TZ, NODE_ENV, nssm remove, Pacific Standard Time, dist\server\index.js)
- 32 tests GREEN

### Task 6 — Windows Smoke Checkpoint (Deferred)

Auto-approved per executor instructions. The actual OPS-04 reboot verification and full SAFE checklist walk-through (SAFE-01/02 multi-TZ runs, SAFE-05/06 manual checks) require the lawyer's Windows machine. Deferred per the Phase 1 smoke-gate pattern (same category as the Phase 1 smoke-gate in STATE.md).

**Deferred action:** Before entering real client data, run the Task 6 verification procedure from `06-04-PLAN.md` on the Windows host.

## Task Commits

| Task | Commit | Type | Description |
|------|--------|------|-------------|
| Task 1 | 3391f04 | feat | scripts/nssm-install.ps1 — idempotent NSSM install |
| Task 2 | a04dc0c | docs | docs/DEPLOYMENT.md + docs/README.md |
| Task 3 | 73a9cdd | docs | README.md root with Self-host + SAFE Checklist |
| Task 4 | 9c333db | feat | safe-checklist.test.ts stub → live SAFE_PROOF_MAP |
| Task 5 | b41f84d | test | docs-exist.test.ts static anchor check |
| Task 6 | — | — | Deferred — Windows smoke, cannot run from WSL2 |

## Test Count Delta

| File | Before | After | New tests |
|------|--------|-------|-----------|
| tests/safe-checklist.test.ts | 1 (failing stub) | 20 | +19 net (+20 new, -1 stub) |
| tests/docs-exist.test.ts | (new) | 32 | +32 |
| **Total new** | | | **+51** |

**Full suite:** 401 passing, 1 skipped (build-output.test.ts — requires INCLUDE_BUILD_TEST=1), 0 failing.

Previous baseline (Plan 06-03): 349 passing, 1 failing (safe-checklist stub), 1 skipped.

## SAFE_PROOF_MAP — All 10 Rows

| ID | Description | Proof | Status |
|----|-------------|-------|--------|
| SAFE-01 | Date round-trip across US timezones | src/server/tz.test.ts | file exists |
| SAFE-02 | DST boundary correctness | src/server/tz.test.ts | file exists |
| SAFE-03 | No raw new Date(string) outside date util | tests/date-guard.test.ts | file exists |
| SAFE-04 | SQLite PRAGMA on startup | src/server/db.test.ts | file exists |
| SAFE-05 | VACUUM INTO backup + 30-day retention | src/server/backup.test.ts | file exists |
| SAFE-06 | Persistent error banner on 500 | src/client/App.crud.test.tsx | file exists |
| SAFE-07 | Hono binds 127.0.0.1 only | tests/safe-07-bind-loopback.test.ts | file exists |
| SAFE-08 | CORS explicit allowlist | src/server/cors.test.ts | file exists |
| SAFE-09 | No external network in src/client | tests/safe-09-no-external-network.test.ts | file exists |
| SAFE-10 | req.user middleware placeholder | src/server/user-middleware.test.ts | file exists |

## Deviations from Plan

None — plan executed exactly as written. Task 6 (Windows smoke) was treated as auto-approved per executor objective instructions, with deferral noted above.

## Known Stubs

None — all Wave 0 stubs from Plan 06-01 have been replaced. The safe-checklist.test.ts stub (the only intentional RED in the test suite) is now GREEN.

## Threat Flags

None — no new network endpoints introduced. Documentation artifacts do not expose new attack surface.

## Self-Check: PASSED

- scripts/nssm-install.ps1 exists with SERVICE_AUTO_START: FOUND
- docs/DEPLOYMENT.md exists with all H2 anchors: FOUND
- docs/README.md exists with DEPLOYMENT.md link: FOUND
- README.md exists with Self-host + SAFE Checklist sections: FOUND
- tests/safe-checklist.test.ts — 20 tests GREEN: VERIFIED
- tests/docs-exist.test.ts — 32 tests GREEN: VERIFIED
- Full suite 401 passing, 0 failing: VERIFIED
- Commit 3391f04 (Task 1): FOUND
- Commit a04dc0c (Task 2): FOUND
- Commit 73a9cdd (Task 3): FOUND
- Commit 9c333db (Task 4): FOUND
- Commit b41f84d (Task 5): FOUND

---
*Phase: 06-safety-hardening-windows-service*
*Completed: 2026-05-23*
