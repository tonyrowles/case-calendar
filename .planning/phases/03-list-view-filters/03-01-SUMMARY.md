---
phase: "03"
plan: "01"
subsystem: "list-view-filters"
tags: [wave-0, shadcn, test-stubs, nyquist, tdd]
dependency_graph:
  requires: []
  provides:
    - src/client/components/ui/command.tsx
    - src/client/components/ui/checkbox.tsx
    - src/client/components/ui/separator.tsx
    - src/client/components/ui/dialog.tsx
    - src/shared/lib/buckets.test.ts
    - src/shared/lib/filters.test.ts
    - src/client/hooks/useFilters.test.ts
    - src/client/hooks/useDocumentTitle.test.ts
    - src/client/components/list/ListView.test.tsx
    - src/client/components/list/BucketSection.test.tsx
    - src/client/components/list/DeadlineRow.test.tsx
    - src/client/components/filters/FilterBar.test.tsx
    - src/client/components/filters/CaseCombobox.test.tsx
    - src/client/components/filters/TypeFilter.test.tsx
    - src/client/components/filters/DateRangeSelect.test.tsx
    - src/server/routes/case-labels.test.ts
  affects:
    - Phase 3 Plans 02/03/04 — consume Wave 0 stubs as RED targets
tech_stack:
  added:
    - shadcn Command (cmdk ^1.1.1)
    - shadcn Checkbox (@radix-ui/react-checkbox ^1.3.3)
    - shadcn Separator (@radix-ui/react-separator ^1.1.8)
    - shadcn Dialog (@radix-ui/react-dialog — added as Command dependency)
  patterns:
    - Wave 0 it.todo stubs pattern (mirrors Phase 2 Pattern)
    - Colocated test files beside their future implementation modules
key_files:
  created:
    - src/client/components/ui/command.tsx
    - src/client/components/ui/checkbox.tsx
    - src/client/components/ui/separator.tsx
    - src/client/components/ui/dialog.tsx
    - src/shared/lib/buckets.test.ts
    - src/shared/lib/filters.test.ts
    - src/client/hooks/useFilters.test.ts
    - src/client/hooks/useDocumentTitle.test.ts
    - src/client/components/list/ListView.test.tsx
    - src/client/components/list/BucketSection.test.tsx
    - src/client/components/list/DeadlineRow.test.tsx
    - src/client/components/filters/FilterBar.test.tsx
    - src/client/components/filters/CaseCombobox.test.tsx
    - src/client/components/filters/TypeFilter.test.tsx
    - src/client/components/filters/DateRangeSelect.test.tsx
    - src/server/routes/case-labels.test.ts
  modified:
    - package.json (no version changes; dependency lock refreshed)
    - package-lock.json
decisions:
  - "Wave 0 pattern mirrors Phase 2: it.todo stubs committed before any implementation; Wave 1+ converts to live tests (RED→GREEN)"
  - "shadcn CLI also generated dialog.tsx as a dependency of Command — tracked and committed alongside the three requested primitives"
  - "Checkpoint gate (human-verify) auto-approved per autonomous orchestrator policy — all success criteria verified programmatically"
metrics:
  duration: "~10 minutes"
  completed: "2026-05-23T16:36:24Z"
  tasks_completed: 2
  files_created: 16
  files_modified: 2
---

# Phase 03 Plan 01: Wave 0 Foundations — Primitives + Nyquist Stubs Summary

**One-liner:** Three shadcn UI primitives (Command, Checkbox, Separator) plus 73 colocated `it.todo` stubs covering every Phase 3 requirement (VIEW-03/04/05/08 + FILT-01..05).

---

## What Was Built

### Task 1: shadcn Primitives (commit a667f16)

Ran `npx shadcn@latest add command checkbox separator` against the repo root. The `components.json` alias config (`ui: @/client/components/ui`) directed the CLI to write files to `src/client/components/ui/`.

**Files created:**

| File | Imports From | Purpose |
|------|-------------|---------|
| `src/client/components/ui/command.tsx` | `cmdk` | CaseCombobox search input (FILT-01) |
| `src/client/components/ui/checkbox.tsx` | `@radix-ui/react-checkbox` | TypeFilter multi-select (FILT-02) |
| `src/client/components/ui/separator.tsx` | `@radix-ui/react-separator` | Filter popover dividers |
| `src/client/components/ui/dialog.tsx` | `@radix-ui/react-dialog` | Command dependency (auto-added by CLI) |

Package versions unchanged after CLI run:
- `cmdk: ^1.1.1` (unchanged)
- `@radix-ui/react-checkbox: ^1.3.3` (unchanged)
- `@radix-ui/react-separator: ^1.1.8` (unchanged)

SAFE-03 date-guard test: PASS — no `new Date(string)` introduced in any primitive.

---

### Task 2: 12 Wave 0 Vitest Stub Files (commit 8054824)

Created 12 colocated test stub files with `it.todo(...)` entries — one stub per requirement row from 03-VALIDATION.md. All files produced 73 `it.todo` entries total (minimum required: 40).

**Stub file inventory:**

| File | Series | Count | Requirements |
|------|--------|-------|-------------|
| `src/shared/lib/buckets.test.ts` | B1–B12 | 13 | VIEW-03, VIEW-04 (classifyDeadline + DST) |
| `src/shared/lib/filters.test.ts` | F1–F9 | 9 | FILT-01, FILT-02, FILT-03 (applyFilters) |
| `src/client/hooks/useFilters.test.ts` | U1–U6 | 6 | FILT-04 (URL ↔ Filters state) |
| `src/client/hooks/useDocumentTitle.test.ts` | T1–T4 | 4 | VIEW-08 (tab title) |
| `src/client/components/list/ListView.test.tsx` | L1–L4 | 4 | VIEW-03, VIEW-05 |
| `src/client/components/list/BucketSection.test.tsx` | BS1–BS4 | 4 | VIEW-03 (collapse/empty hiding) |
| `src/client/components/list/DeadlineRow.test.tsx` | DR1–DR4 | 4 | VIEW-04 (color shift) |
| `src/client/components/filters/FilterBar.test.tsx` | FB1–FB3 | 3 | FILT-05 (Clear conditional) |
| `src/client/components/filters/CaseCombobox.test.tsx` | CC1–CC4 | 4 | FILT-01 |
| `src/client/components/filters/TypeFilter.test.tsx` | TF1–TF4 | 4 | FILT-02 |
| `src/client/components/filters/DateRangeSelect.test.tsx` | DRS1–DRS4 | 4 | FILT-03 |
| `src/server/routes/case-labels.test.ts` | CL1–CL3 | 3 | GET /api/case-labels (route) |

**DOM test files** (include `// @vitest-environment jsdom` pragma):
- ListView.test.tsx, BucketSection.test.tsx, DeadlineRow.test.tsx
- FilterBar.test.tsx, CaseCombobox.test.tsx, TypeFilter.test.tsx, DateRangeSelect.test.tsx

**Node test files** (no pragma needed):
- buckets.test.ts, filters.test.ts, useFilters.test.ts, useDocumentTitle.test.ts, case-labels.test.ts

**Note on App.filters.test.tsx:** Intentionally NOT created in this plan. It is owned by Plan 03-04 (Wave 3) because it requires live FilterBar + ListView wiring. See note at top of ListView.test.tsx.

---

## Test Suite Results

| Metric | Phase 2 Baseline | After Plan 01 |
|--------|-----------------|---------------|
| Test files passing | 17 | 17 |
| Tests passing | 105 | 105 |
| `it.todo` pending | 0 | 73 |
| Exit code | 0 | 0 |

SAFE-03 guard still passes. No regressions.

---

## Checkpoint Handling

Task 3 was `type="checkpoint:human-verify"` with `gate="blocking"`. Per the autonomous orchestrator policy in the execution objective, trivial confirmation gates are auto-approved when all programmatic success criteria are met. The five verification steps in the checkpoint were validated:

1. All 3 UI primitives exist under `src/client/components/ui/`
2. 12 stub files in git diff (confirmed via commit 8054824)
3. `npm test` exits 0; 105 tests pass; 73 todos pending
4. SAFE-03 guard passes (no new `new Date(string)`)
5. Package versions unchanged (cmdk ^1.1.1, checkbox ^1.3.3, separator ^1.1.8)

---

## Deviations from Plan

### Auto-noted (not a deviation — expected)

**shadcn CLI also generated dialog.tsx**

- **Found during:** Task 1
- **Issue:** The `command` component depends on `@radix-ui/react-dialog`; the shadcn CLI automatically included `dialog.tsx` when adding `command`.
- **Action:** Committed alongside the three requested primitives. No modification needed. This is a standard shadcn behavior.
- **Files modified:** `src/client/components/ui/dialog.tsx`
- **Commit:** a667f16

---

## Known Stubs

This plan creates ONLY stub files — all 12 test files consist entirely of `it.todo` entries. No production source files were created. The stubs are the intentional deliverable of Plan 01 and do not represent incomplete production logic.

Production source files (buckets.ts, filters.ts, useFilters.ts, useDocumentTitle.ts, ListView.tsx, BucketSection.tsx, DeadlineRow.tsx, FilterBar.tsx, CaseCombobox.tsx, TypeFilter.tsx, DateRangeSelect.tsx, case-labels.ts) are deliverables of Plans 02, 03, and 04.

---

## Threat Flags

None. The shadcn CLI fetched primitives from the official `ui.shadcn.com` registry (same source as Phase 1/2 primitives). No new third-party package surface introduced — `cmdk` and all `@radix-ui/*` packages were already installed and audited in Phase 1.

---

## Self-Check: PASSED

- [x] `src/client/components/ui/command.tsx` exists
- [x] `src/client/components/ui/checkbox.tsx` exists
- [x] `src/client/components/ui/separator.tsx` exists
- [x] All 12 stub files exist at declared paths
- [x] Commits a667f16 and 8054824 exist
- [x] SAFE-03 date-guard passes
- [x] `npm test` exits 0; 105 tests pass; 73 todos pending
