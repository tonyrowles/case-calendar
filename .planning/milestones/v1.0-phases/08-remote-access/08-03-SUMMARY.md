---
phase: 08-remote-access
plan: "03"
subsystem: documentation
tags:
  - documentation
  - tailscale
  - deployment
  - remote-access
dependency_graph:
  requires:
    - 08-01  # TAILSCALE_HOSTNAME env var + cors.ts changes (code this doc references)
    - 08-02  # Tailscale-User-Login header + /api/identity endpoint (code this doc references)
  provides:
    - REMOTE-01-operability  # operator runbook enabling phone/laptop reachability
    - REMOTE-02-docs         # tailscale serve --bg documented as single command
  affects:
    - docs/DEPLOYMENT.md
    - README.md
    - tests/docs-exist.test.ts
tech_stack:
  added: []
  patterns:
    - "operator runbook: numbered steps + PowerShell code blocks + warning blockquotes"
    - "docs-exist.test.ts anchor array extension for Phase 8"
key_files:
  created: []
  modified:
    - docs/DEPLOYMENT.md
    - README.md
    - tests/docs-exist.test.ts
decisions:
  - "Inserted new section between Uninstall and SAFE Checklist Summary (checklist stays last as quick reference)"
  - "Three-arg NSSM quoted form used for AppEnvironmentExtra (matches nssm-install.ps1 pattern)"
  - "SAFE-07 (127.0.0.1:3747 bind) reaffirmed in both intro paragraph and closing paragraph"
  - "describe block label updated to OPS-03 + REMOTE-01/02 (traceability preserved)"
metrics:
  duration: "~3 minutes"
  completed: "2026-05-24"
  tasks_completed: 3
  files_modified: 3
requirements:
  - REMOTE-01
  - REMOTE-02
---

# Phase 8 Plan 03: Remote Access Documentation Summary

**One-liner:** Tailscale Serve runbook in DEPLOYMENT.md with NSSM CORS env-var setup, 5-pitfall troubleshooting, and SAFE-07 reaffirmation; README cross-link; docs-exist anchors for Phase 8.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add "Remote Access via Tailscale" section to DEPLOYMENT.md | 54c4d2c | docs/DEPLOYMENT.md |
| 2 | Add "Remote Access" subsection to README.md | 2f8ff04 | README.md |
| 3 | Extend tests/docs-exist.test.ts with Phase 8 anchors | da04394 | tests/docs-exist.test.ts |

## What Was Built

### docs/DEPLOYMENT.md — New Section

New `## Remote Access via Tailscale` section inserted at line 141, ending at line 269 (before `## SAFE Checklist Summary` at line 270).

**Subsections:**
1. `### Prerequisites` — Tailscale on host + client, NSSM service installed
2. `### Enable Tailscale Serve` — `tailscale serve --bg http://127.0.0.1:3747` (persists across reboots), `tailscale serve status` verification
3. `### Configure CORS for the Tailscale Origin` — three-arg NSSM set command with `TAILSCALE_HOSTNAME`, two explicit warnings (hostname-only format; restart required)
4. `### Verify Remote Access` — phone-side URL check, `/api/identity` for `Tailscale-User-Login` header confirmation, host-side log grep
5. `### Optional: HTTPS via Tailscale Auto-Cert` — `tailscale serve --bg --https=443 http://127.0.0.1:3747`
6. `### Troubleshooting` — 4 symptom/cause/fix entries covering all 5 RESEARCH.md pitfalls

**Key anchors present:**
- `## Remote Access via Tailscale` (1 occurrence)
- `tailscale serve --bg http://127.0.0.1:3747` (1 occurrence in enable step + referred in optional HTTPS)
- `TAILSCALE_HOSTNAME` (9 occurrences)
- `Tailscale-User-Login` (3 occurrences)
- `/api/identity` (4 occurrences)
- `127.0.0.1:3747` (15 total occurrences including existing + new section)

### README.md — New Subsection

New `## Remote Access` subsection at line 27, between `## Self-host on Windows` (line 17) and `## SAFE Checklist` (line 35). Mirrors the one-paragraph + DEPLOYMENT.md link pattern used by `## Self-host on Windows`.

Link: `./docs/DEPLOYMENT.md#remote-access-via-tailscale`

### tests/docs-exist.test.ts — Extended DOCS Array

7 new anchors added (5 to `docs/DEPLOYMENT.md` entry, 2 to `README.md` entry):

| Anchor | File Entry | Purpose |
|--------|-----------|---------|
| `## Remote Access via Tailscale` | DEPLOYMENT.md | Section heading — REMOTE-02 |
| `tailscale serve --bg http://127.0.0.1:3747` | DEPLOYMENT.md | Exact setup command — REMOTE-02 |
| `TAILSCALE_HOSTNAME` | DEPLOYMENT.md | Env var name cross-reference |
| `Tailscale-User-Login` | DEPLOYMENT.md | Identity header reference |
| `/api/identity` | DEPLOYMENT.md | Verification endpoint |
| `## Remote Access` | README.md | Subsection heading |
| `docs/DEPLOYMENT.md#remote-access-via-tailscale` | README.md | Cross-link anchor |

describe label updated: `OPS-03 + REMOTE-01/02: Phase 6 + Phase 8 documentation artifacts exist with required anchors`

## Verification Results

```
cross-env TZ=America/Los_Angeles vitest run tests/docs-exist.test.ts
Test Files  1 passed (1)
Tests  39 passed (39)

Full suite:
Test Files  62 passed | 1 skipped (63)
Tests  476 passed | 1 skipped (477)
```

All 39 anchor tests pass (7 new + 32 existing Phase 6 anchors). No regressions.

### Acceptance Criteria Checks

```
grep -c "^## Remote Access via Tailscale$" docs/DEPLOYMENT.md  → 1 (PASS)
grep -c "tailscale serve --bg http://127.0.0.1:3747" docs/DEPLOYMENT.md → 1 (PASS)
grep -c "TAILSCALE_HOSTNAME" docs/DEPLOYMENT.md → 9 (≥3 required, PASS)
grep -c "Tailscale-User-Login" docs/DEPLOYMENT.md → 3 (≥1 required, PASS)
grep -c "/api/identity" docs/DEPLOYMENT.md → 4 (≥1 required, PASS)
grep -c "127\.0\.0\.1:3747" docs/DEPLOYMENT.md → 15 (≥2 required, PASS)
## Remote Access via Tailscale at line 141 < ## SAFE Checklist Summary at line 270 (PASS)
grep -c "^## Remote Access$" README.md → 1 (PASS)
grep -c "docs/DEPLOYMENT.md#remote-access-via-tailscale" README.md → 1 (PASS)
grep -c "Tailscale" README.md → 2 (≥2 required, PASS)
```

## REMOTE-01/REMOTE-02 Acceptance

Per 08-VALIDATION.md "Manual-Only Verifications": REMOTE-01 (app reachable from phone via tailnet) and REMOTE-02 (documented as a single `tailscale serve` command) are fulfilled by the operator following this runbook. Automated vitest cannot simulate a physical tailnet device. Manual smoke test required: follow DEPLOYMENT.md Remote Access section from a real tailnet device.

## Phase 8 Completion

PLANs 01 + 02 + 03 together deliver all four requirements:
- REMOTE-01: operator runbook in DEPLOYMENT.md enables phone/laptop reachability
- REMOTE-02: single `tailscale serve --bg http://127.0.0.1:3747` command documented, no app code changes needed
- REMOTE-03: TAILSCALE_HOSTNAME CORS extension (Plan 01)
- REMOTE-04: Tailscale-User-Login header + /api/identity endpoint (Plan 02)

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None introduced by this plan. Pre-existing "SAFE-10 req.user middleware placeholder" text in README.md and DEPLOYMENT.md SAFE tables refers to the test file name, not a code stub.

## Threat Flags

No new network endpoints, auth paths, file access patterns, or schema changes introduced. This plan is documentation-only.

## Self-Check: PASSED

Files exist:
- [x] docs/DEPLOYMENT.md — modified, contains all required anchors
- [x] README.md — modified, contains ## Remote Access and DEPLOYMENT.md#remote-access-via-tailscale
- [x] tests/docs-exist.test.ts — modified, 7 new anchors added

Commits exist:
- [x] 54c4d2c — docs(08-03): add Remote Access via Tailscale section to DEPLOYMENT.md
- [x] 2f8ff04 — docs(08-03): add Remote Access subsection to README.md
- [x] da04394 — test(08-03): extend docs-exist.test.ts with Phase 8 REMOTE anchors
