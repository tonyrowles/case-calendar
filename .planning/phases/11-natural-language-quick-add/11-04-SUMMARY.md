---
phase: 11-natural-language-quick-add
plan: 04
subsystem: docs-and-operability
tags: [docs, deployment, decisions, env-config, NL-04, NL-02, project-md]
dependency_graph:
  requires: [11-01, 11-02, 11-03]
  provides: [NL-04-decision-record, NL-02-operator-runbook, parse-once-cli]
  affects: [.planning/PROJECT.md, docs/DEPLOYMENT.md, README.md, .env.example, tests/docs-exist.test.ts, package.json]
tech_stack:
  added: []
  patterns: [debug-cli-pattern (mirrors email:once), docs-exist-anchor-regression-guard]
key_files:
  created:
    - src/server/scripts/parse-once.ts
  modified:
    - .planning/PROJECT.md
    - docs/DEPLOYMENT.md
    - README.md
    - .env.example
    - tests/docs-exist.test.ts
    - package.json
decisions:
  - "Locked NL-04 decision row text verbatim from CONTEXT.md; did not reword"
  - "parse:once CLI reads from real production DB (data/deadlines.db) so typeIds match production"
  - "New .planning/PROJECT.md entry added to docs-exist.test.ts for NL-04 regression protection"
metrics:
  duration: "~20 minutes"
  completed: "2026-05-24"
  tasks_completed: 2
  files_changed: 6
  files_created: 1
---

# Phase 11 Plan 04: Documentation + Operability Artifacts Summary

**One-liner:** Anthropic Claude NL parser decision recorded in PROJECT.md + full operator runbook in DEPLOYMENT.md + parse:once debug CLI + docs regression anchors.

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | PROJECT.md NL decision row + Context note + DEPLOYMENT.md Phase 11 section + README cross-link + .env.example entry | 6cc14e6 | .planning/PROJECT.md, docs/DEPLOYMENT.md, README.md, .env.example |
| 2 | parse:once debug CLI + package.json script + docs-exist anchors | 5897d79 | src/server/scripts/parse-once.ts, package.json, tests/docs-exist.test.ts |

## Requirements Addressed

- **NL-04** — PROJECT.md Key Decisions table now records the Anthropic Claude parser choice using the locked verbatim text from 11-CONTEXT.md. The Context section notes NL parsing is the one deliberate exception to the "no third-party data" rule.
- **NL-02 (operability)** — DEPLOYMENT.md Phase 11 section covers: Configure ANTHROPIC_API_KEY, Skipping This Feature, Manual Debug (parse:once), Cost Tracking, Privacy Note, Troubleshooting, Resource Usage.

## Documentation Files Modified

| File | Changes | Anchor Count |
|------|---------|--------------|
| .planning/PROJECT.md | Added NL parser Key Decisions row (verbatim from CONTEXT.md) + NL parsing exception bullet in Context | 2 new anchors in docs-exist |
| docs/DEPLOYMENT.md | Added ## NL Quick-Add (Phase 11) section with 8 subsections | 5 new anchors in docs-exist |
| README.md | Added ## NL Quick-Add section with DEPLOYMENT cross-link | 2 new anchors in docs-exist |
| .env.example | Added ANTHROPIC_API_KEY= with Phase 11 comment block | 2 new anchors in docs-exist |

## parse:once CLI

**Path:** `src/server/scripts/parse-once.ts`

**Usage:** `npm run parse:once -- "Smith deposition June 15"`

**Behavior:**
- Loads ANTHROPIC_API_KEY from `.env.local` via dotenv
- If key unset: prints `ANTHROPIC_API_KEY is not set in .env.local. See docs/DEPLOYMENT.md#nl-quick-add-phase-11` and exits 1
- If key set: calls `parseDeadline()` from nl-parser.ts with real DB types, prints JSON result to stdout
- Reads deadline types from production DB (data/deadlines.db) so typeIds match real values

**Manual smoke test (without ANTHROPIC_API_KEY set):**
Running `npm run parse:once -- "test"` when key is absent prints the "unconfigured" error and exits 1, confirming the error path works without live API access.

## Docs-Exist Regression Anchors Added

### README.md (2 new)
- `'## NL Quick-Add'`
- `'docs/DEPLOYMENT.md#nl-quick-add-phase-11'`

### docs/DEPLOYMENT.md (5 new)
- `'## NL Quick-Add (Phase 11)'`
- `'ANTHROPIC_API_KEY'`
- `'parse:once'`
- `'console.anthropic.com'`
- `'claude-sonnet-4-6'`

### .env.example (2 new)
- `'ANTHROPIC_API_KEY'`
- `'Phase 11: NL Quick-Add'`

### .planning/PROJECT.md (NEW entry — 5 anchors)
- `'## Key Decisions'`
- `'NL parser uses Anthropic Claude'`
- `'ANTHROPIC_API_KEY'`
- `'Accepted scope deviation'`
- `'NL parsing exception (Phase 11)'`

## Test Results

```
docs-exist.test.ts:  82 tests passed (0 failed)
Full suite:          613 passed | 1 skipped (pre-existing)
```

## Phase 11 Requirements Coverage

| Requirement | Plans |
|-------------|-------|
| NL-01 | 11-03 |
| NL-02 | 11-01, 11-02, 11-04 |
| NL-03 | 11-03 |
| NL-04 | 11-04 |

All four NL requirements appear in at least one plan.

## Phase 11 Completion Handoff

Phase 11 is feature-complete across all 4 plans:
- **Plan 01:** nl-parser.ts Anthropic SDK wrapper + tests
- **Plan 02:** POST /api/deadlines/parse route + tests
- **Plan 03:** CommandPaletteShell NL wiring + nlSource state in App.tsx + tests
- **Plan 04:** Documentation, operability artifacts, parse:once CLI (this plan)

**Manual UAT items still pending** (from 11-VALIDATION.md — requires live Anthropic API key):
1. Press Cmd+K, type "Smith v. Jones deposition June 15", press Enter — verify form opens prefilled
2. Verify user must click Save (no auto-save)
3. Test without ANTHROPIC_API_KEY — verify "NL parser disabled" message in palette
4. Run `npm run parse:once -- "Smith deposition June 15"` with key set — verify JSON output

## Deviations from Plan

None — plan executed exactly as written.

## Threat Dispositions

| Threat ID | Mitigation |
|-----------|-----------|
| T-11-04-DOC-DRIFT | docs-exist.test.ts anchors added — all 14 new anchors verified passing |
| T-11-04-KEY-COMMIT | .env.example is the only env file in repo; .gitignore covers .env* (verified by existing anchor) |
| T-11-04-CLI-LEAK | parse:once prints operator-controlled data only; no escalation |
| T-11-04-PROJECT-DECISION-DRIFT | "NL parser uses Anthropic Claude" anchor in docs-exist protects the locked CONTEXT.md text |

## Self-Check: PASSED

- [ ] `.planning/PROJECT.md` contains "NL parser uses Anthropic Claude": FOUND
- [ ] `.planning/PROJECT.md` contains "NL parsing exception (Phase 11)": FOUND
- [ ] `docs/DEPLOYMENT.md` contains "## NL Quick-Add (Phase 11)": FOUND
- [ ] `README.md` contains "## NL Quick-Add": FOUND
- [ ] `.env.example` contains "ANTHROPIC_API_KEY": FOUND
- [ ] `src/server/scripts/parse-once.ts` exists: FOUND
- [ ] Commit 6cc14e6 exists: VERIFIED
- [ ] Commit 5897d79 exists: VERIFIED
- [ ] All docs-exist tests pass: 82/82 PASSED
- [ ] Full suite green: 613 passed, 0 failed
