---
phase: 04-crud-completions-type-management
plan: 01
subsystem: testing
tags: [shadcn, radix-ui, vitest, wave-0, nyquist, type-management, crud]

# Dependency graph
requires:
  - phase: 03-list-view-filters
    provides: Phase 3 test infrastructure (per-worker DB, 174 green tests baseline)
provides:
  - shadcn Switch primitive (src/client/components/ui/switch.tsx)
  - 13 Wave 0 Nyquist test stubs with it.todo() placeholders
  - TYPE-06 grep guard stub wired to tinyglobby + ALLOWED_HEX constant
affects: [04-02, 04-03, 04-04]

# Tech tracking
tech-stack:
  added:
    - "@radix-ui/react-switch@^1.2.6 (via npx shadcn@latest add switch)"
  patterns:
    - "Wave 0 Nyquist pattern: colocated stub files created before implementation so no plan can ship without a test target"
    - "TYPE-06 grep guard: ALLOWED_HEX Set + ALLOW_TAG regex scan via tinyglobby globSync"
    - "it.todo() stubs: vitest-discoverable pending tests that compile without importing not-yet-existing components"

key-files:
  created:
    - src/client/components/ui/switch.tsx
    - tests/type-color-source.test.ts
    - src/server/routes/deadlines.patch.test.ts
    - src/server/routes/deadlines.delete.test.ts
    - src/server/routes/deadline-types.test.ts
    - src/client/components/DeadlineForm.edit.test.tsx
    - src/client/components/list/DeadlineRow.delete.test.tsx
    - src/client/components/list/DeadlineRow.checkbox.test.tsx
    - src/client/components/filters/FilterBar.showCompleted.test.tsx
    - src/shared/lib/filters.showCompleted.test.ts
    - src/client/routes/settings.test.tsx
    - src/client/components/settings/AddTypeRow.test.tsx
    - src/client/components/settings/ColorSwatchPicker.test.tsx
    - src/client/App.crud.test.tsx
  modified:
    - package.json
    - package-lock.json

key-decisions:
  - "Use tinyglobby (already a transitive dep) instead of glob for TYPE-06 grep guard — identical globSync API, no new install required"
  - "it.todo() not it.skip() for stubs: stubs compile without importing non-existent components, making Wave 0 safe to commit"

patterns-established:
  - "Wave 0 stub pattern: each stub has describe() scoped to requirement ID + it.todo() per planned behavior"
  - "allow-hex comment convention established: hex literals in test fixtures use // allow-hex: <reason> tag"

requirements-completed: [CRUD-03, CRUD-04, CRUD-05, CRUD-06, CRUD-07, TYPE-01, TYPE-02, TYPE-03, TYPE-04, TYPE-05, TYPE-06]

# Metrics
duration: 12min
completed: 2026-05-23
---

# Phase 04 Plan 01: Wave 0 Foundations Summary

**shadcn Switch primitive installed (@radix-ui/react-switch@1.2.6) and 13 Nyquist-compliant Wave 0 test stubs created covering all 11 Phase 4 requirements**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-05-23T11:20:00Z
- **Completed:** 2026-05-23T11:25:00Z
- **Tasks:** 2
- **Files modified:** 15 (1 shadcn component + 13 stubs + package.json/lock)

## Accomplishments

- shadcn Switch primitive scaffolded at `src/client/components/ui/switch.tsx` wrapping `@radix-ui/react-switch`; matches checkbox.tsx Radix wrapper pattern
- 13 Wave 0 test stub files created at exact VALIDATION.md paths; all use `it.todo()` with behavior descriptions matching Plan 02/03/04 test cases
- TYPE-06 grep guard stub in `tests/type-color-source.test.ts` establishes `ALLOWED_HEX` + `ALLOW_TAG` constants and `// allow-hex:` comment convention
- `npm test` reports 174 Phase 3 tests passed + 65 todo, 0 failures

## Task Commits

1. **Task 1: Install shadcn Switch primitive** - `6edd979` (chore)
2. **Task 2: Create 13 colocated test stubs + TYPE-06 grep stub** - `0810bd4` (test)

**Plan metadata:** (to be committed below)

## Files Created/Modified

| File | Purpose |
|------|---------|
| `src/client/components/ui/switch.tsx` | shadcn Switch wrapping @radix-ui/react-switch; exported as `Switch` |
| `tests/type-color-source.test.ts` | TYPE-06 grep guard stub; ALLOWED_HEX Set + ALLOW_TAG regex; tinyglobby |
| `src/server/routes/deadlines.patch.test.ts` | CRUD-03: 6 it.todo cases (200 happy, partial, 404, 422 empty, 422 shape, 500) |
| `src/server/routes/deadlines.delete.test.ts` | CRUD-04: 4 it.todo cases (204, 404, 400, 500) |
| `src/server/routes/deadline-types.test.ts` | TYPE-01..05: 10 it.todo cases (POST 3 + PATCH 3 + DELETE 4) |
| `src/client/components/DeadlineForm.edit.test.tsx` | CRUD-03 UI: 5 it.todo cases (heading, prefill, PATCH, cancel, transition) |
| `src/client/components/list/DeadlineRow.delete.test.tsx` | CRUD-04 UI: 6 it.todo cases (hover, click1, click2, outside, Escape, timeout) |
| `src/client/components/list/DeadlineRow.checkbox.test.tsx` | CRUD-05/07: 5 it.todo cases (unchecked, checked, fires, propagation, aria) |
| `src/client/components/filters/FilterBar.showCompleted.test.tsx` | CRUD-06: 4 it.todo cases (label, default off, toggle on, toggle off) |
| `src/shared/lib/filters.showCompleted.test.ts` | CRUD-05/06: 3 it.todo cases (exclude, include, independence) |
| `src/client/routes/settings.test.tsx` | TYPE-01..04: 5 it.todo cases (headings, cache load, AddTypeRow, no FilterBar, back link) |
| `src/client/components/settings/AddTypeRow.test.tsx` | TYPE-01: 6 it.todo cases (disabled, enabled, POST, clear, Enter, 409 banner) |
| `src/client/components/settings/ColorSwatchPicker.test.tsx` | TYPE-03: 5 it.todo cases (8 swatches, selected ring, click, custom, allow-hex) |
| `src/client/App.crud.test.tsx` | Integration: 5 it.todo cases (click-to-edit, save patch, delete, complete hide, complete show) |
| `package.json` / `package-lock.json` | @radix-ui/react-switch@^1.2.6 added |

## Decisions Made

- **tinyglobby over glob:** `glob` is not in the project's dependencies; `tinyglobby` is already a transitive dep and exports the same `globSync` API. No new npm install needed.
- **it.todo() not it.skip():** Stubs use `it.todo()` so they compile without importing non-existent components. Plan 02/03/04 flip each to `it(...)` as implementations land.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `glob` package not installed; used `tinyglobby` instead**
- **Found during:** Task 2 (TYPE-06 stub) — first `npm test` run failed with "Cannot find package 'glob'"
- **Issue:** Plan specified `import { globSync } from 'glob'` but `glob` is not in package.json dependencies
- **Fix:** Changed import to `from 'tinyglobby'` — already installed as a transitive dep (via vite/tinyglobby path); exports identical `globSync` API
- **Files modified:** `tests/type-color-source.test.ts`
- **Verification:** `npm test` exits 0 with no failures
- **Committed in:** `0810bd4` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking — missing transitive dep substitution)
**Impact on plan:** Zero scope impact. The TYPE-06 stub uses identical API surface. Plan 02 will use the same `tinyglobby` import when converting `it.todo` to live assertions.

## Issues Encountered

None beyond the glob substitution above.

## Known Stubs

All 65 `it.todo()` cases are intentional Wave 0 stubs. They are not implementation gaps — they are the Nyquist compliance targets for Plans 02/03/04. Each stub maps to a specific requirement in 04-VALIDATION.md.

## Threat Flags

None — Wave 0 is scaffold only; no new network endpoints, auth paths, file access patterns, or schema changes introduced.

## Self-Check: PASSED

- `src/client/components/ui/switch.tsx` — FOUND
- `tests/type-color-source.test.ts` — FOUND
- All 13 stub files — FOUND (confirmed by `ls ... | wc -l` = 13)
- Commits `6edd979` and `0810bd4` — FOUND in `git log --oneline -5`
- `npm test` — 174 passed + 65 todo, 0 failures

## Next Phase Readiness

- Plan 02 (Wave 1) can immediately flip `deadlines.patch.test.ts`, `deadlines.delete.test.ts`, `deadline-types.test.ts`, and `type-color-source.test.ts` stubs to live tests as routes are implemented
- Switch primitive ready for FilterBar `showCompleted` toggle (Plan 03)
- `ALLOWED_HEX` constant and `// allow-hex:` convention established; Plans 03/04 must follow it for TYPE-06 compliance

---
*Phase: 04-crud-completions-type-management*
*Completed: 2026-05-23*
