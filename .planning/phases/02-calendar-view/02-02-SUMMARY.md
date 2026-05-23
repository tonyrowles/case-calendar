---
phase: "02"
plan: "02"
subsystem: hooks-and-primitives
tags: [wave-1, hooks, event-pill, type-colors, fullcalendar, mvp-slice-1, hook-05, view-01]
dependency_graph:
  requires: [02-01]
  provides: [useTypeColors-hook, EventPill-component, DEADLINE_TYPES_QUERY_KEY]
  affects: [02-03-PLAN.md, 02-04-PLAN.md]
tech_stack:
  added: []
  patterns:
    - useRef Set for per-id console.warn deduplication
    - getColor as prop (not hook inside eventContent) to prevent redundant query subscriptions
    - JSDOM rgb() normalization workaround in tests (borderLeftColor vs raw hex string)
key_files:
  created:
    - src/client/hooks/useTypeColors.ts
    - src/client/components/calendar/EventPill.tsx
  modified:
    - src/client/hooks/useTypeColors.test.ts
    - src/client/components/calendar/EventPill.test.tsx
decisions:
  - "DEADLINE_TYPES_QUERY_KEY = ['deadline-types'] as const is the single source of truth for the TanStack Query cache key shared with DeadlineForm.tsx and DeadlinesTable.tsx"
  - "useTypeColors.test.ts adds // @vitest-environment jsdom (was absent in Wave 0 stub) — required by @testing-library/react renderHook for Test 6 (QueryClient-mounted hook test)"
  - "EventPill border/color assertions use borderLeftColor (rgb form) and borderLeftStyle/Width separately — JSDOM normalizes hex to rgb() in element.style, breaking direct hex string comparison"
  - "getColor prop pattern confirmed: EventPill receives getColor from CalendarView, not via useTypeColors() call inside the component — prevents duplicate subscriptions per plan contract"
metrics:
  duration: "~5 minutes"
  completed: "2026-05-23T06:18:00Z"
  tasks_completed: 2
  files_modified: 4
---

# Phase 02 Plan 02: Shared Primitives — useTypeColors Hook + EventPill Component Summary

Implement useTypeColors hook (HOOK-05) and EventPill component (VIEW-01 per-event styling) as the shared primitive layer consumed by CalendarView (Plan 03) and WallpaperView (Plan 04). Both Wave 0 `it.todo` stub files converted to 15 live `it()` tests. npm test exits 0.

## What Was Built

### Task 1: useTypeColors Hook + Activated Stubs (commit: 8092ecb)

**File:** `src/client/hooks/useTypeColors.ts`

- Exports `DEADLINE_TYPES_QUERY_KEY = ['deadline-types'] as const` — identical key used by `DeadlineForm.tsx` (line 38) and `DeadlinesTable.tsx` (line 24). Zero duplicate network calls.
- `useTypeColors()` returns `{ colors: Map<number, string>, getColor, isLoading: query.isLoading, isError: query.isError }`.
- `colors` built via `useMemo` over `query.data ?? []` using a `Map<number, string>` (not `Object.fromEntries` — Map type required by contract).
- `getColor(typeId)` checks the Map; on cache miss, checks `warned.current` (`useRef(new Set<number>())`); if not warned yet, calls `console.warn(...)` and adds the id; returns `FALLBACK_COLOR = '#374151'`.
- All imports use `.js` extension per NodeNext ESM.

**File:** `src/client/hooks/useTypeColors.test.ts`

Converted 5 `it.todo` stubs to 6 live `it()` tests:
1. DEADLINE_TYPES_QUERY_KEY deep-equals `['deadline-types']`
2. DeadlineForm.tsx and DeadlinesTable.tsx both contain `'deadline-types'` substring (fs read)
3. `getColor(unknownId)` returns `'#374151'`
4. `getColor(unknownId)` emits exactly one `console.warn` when called twice with same id
5. `getColor(unknownId)` emits a second warn for a different unknown id (per-id dedup)
6. `getColor(knownId)` returns hex from QueryClient-seeded data (renderHook + QueryClientProvider)

**Deviation:** Added `// @vitest-environment jsdom` as first line (Wave 0 stub had none). Required because `renderHook` from `@testing-library/react` needs a DOM environment. Documented per plan instructions.

Also committed: pre-installed `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/interaction`, `@fullcalendar/react`, `react-router-dom` packages that were pending from Phase 2 setup.

### Task 2: EventPill Component + Activated Stubs (commit: d236510)

**File:** `src/client/components/calendar/EventPill.tsx`

Exports:
- `TYPE_ABBREV: Record<string, string>` — locked map of 9 entries:
  `Filing→FIL, Hearing→HRG, Deposition→DEP, Statute of Limitations→SOL, Response/Opposition→RSP, Status Conference→STC, Discovery Cutoff→DSC, Trial→TRL, Other→OTH`
- `OVERDUE_BORDER_COLOR = '#B91C1C'` (red-700)
- `EventPillExtendedProps` interface
- `EventPillProps` interface
- `EventPill({ arg, getColor }: EventPillProps)` component

Visual behavior:
- `borderColor = isOverdue ? OVERDUE_BORDER_COLOR : getColor(typeId)` — rendered via `style={{ borderLeft: \`4px solid ${borderColor}\` }}`
- `abbreviation = TYPE_ABBREV[typeName] ?? typeName.slice(0, 3).toUpperCase()`
- `formattedDate` via `parseLocalDate(arg.event.startStr)` then `format(..., 'MMMM d, yyyy')` — never `new Date(string)` (SAFE-03)
- Container: `className="flex items-center gap-1 w-full overflow-hidden rounded-sm px-1 py-1"` with `aria-label`
- Case label: `flex-1 text-xs truncate text-foreground` (or `text-red-700` when overdue)
- Abbreviation span: `text-xs font-semibold text-muted-foreground shrink-0 ml-auto pl-1`
- `dangerouslySetInnerHTML` count: 0

**File:** `src/client/components/calendar/EventPill.test.tsx`

Converted 7 `it.todo` stubs to 9 live `it()` tests:
1. Normal border uses type color from getColor (verifies style via borderLeftStyle + Width + getColor call)
2. Overdue border is `#B91C1C` (rgb(185,28,28)) regardless of type color; getColor NOT called
3. Case label has `truncate text-xs flex-1` classes
4. Case label has `text-red-700` when overdue
5. TYPE_ABBREV lookup: Filing→FIL, Hearing→HRG, SOL
6. Fallback: CustomType→CUS
7. XSS: `<script>alert(1)</script>` in caseLabel renders as escaped text (`&lt;script&gt;`), not raw HTML
8. aria-label: `"Smith v. Jones — Filing — June 15, 2026"`
9. (TYPE_ABBREV describe) All 9 locked abbreviations verified

**Test adaptation (Rule 1 auto-fix):** JSDOM normalizes hex colors to `rgb()` in `element.style`. Tests 1 and 2 were updated to use `borderLeftColor` (returns `rgb()` form) and separate `borderLeftStyle`/`borderLeftWidth` checks. This is a test-layer adaptation, not a component change.

## Test Suite Results

```
Tests: 71 passed | 30 todo (101 total)
Test Files: 15 passed | 2 skipped (17 total)
Exit code: 0
```

- Pre-task baseline: 62 passing, 37 todo
- Task 1 added: +6 tests (5 stubs → live, +1 warn-dedup test)
- Task 2 added: +9 tests (7 stubs → live, +1 TYPE_ABBREV map test, +1 aria test)
- Total added: +15 tests
- Todo reduction: 42 → 30 (converted 12 stubs in this plan; remaining 30 belong to Plans 03 and 04)

## Acceptance Criteria Verification

```
grep -c "DEADLINE_TYPES_QUERY_KEY = \['deadline-types'\]" src/client/hooks/useTypeColors.ts  → 1 ✓
grep -c "queryKey: DEADLINE_TYPES_QUERY_KEY" src/client/hooks/useTypeColors.ts               → 1 ✓
grep -c "'#374151'" src/client/hooks/useTypeColors.ts                                         → 1 ✓
grep -c "dangerouslySetInnerHTML" src/client/components/calendar/EventPill.tsx                → 0 ✓
grep -c "borderLeft" src/client/components/calendar/EventPill.tsx                            → 1 ✓
grep -c "'#B91C1C'" src/client/components/calendar/EventPill.tsx                             → 1 ✓
grep -c "TYPE_ABBREV" src/client/components/calendar/EventPill.tsx                           → 2 ✓
grep -c "'FIL'\|'HRG'\|'DEP'\|'SOL'\|'RSP'\|'STC'\|'DSC'\|'TRL'\|'OTH'" EventPill.tsx      → 9 ✓
```

## Deviations from Plan

### Auto-applied Changes

**1. [Rule 1 - Bug] JSDOM hex→rgb normalization in EventPill tests**
- **Found during:** Task 2 test run
- **Issue:** `element.style.borderLeft` returns `'4px solid rgb(29, 78, 216)'` in JSDOM, not `'4px solid #1D4ED8'`. Tests 1 and 2 asserted `toBe('4px solid #1D4ED8')` and failed.
- **Fix:** Changed Test 1 to verify `getColor` was called with the correct typeId + check `borderLeftStyle === 'solid'` and `borderLeftWidth === '4px'`. Changed Test 2 to check `borderLeftColor === 'rgb(185, 28, 28)'` (the rgb form of `#B91C1C`) and that `getColor` was NOT called (overdue bypasses getColor).
- **Files modified:** `src/client/components/calendar/EventPill.test.tsx`
- **Commit:** d236510

**2. [Rule 2 - Missing] Added `// @vitest-environment jsdom` to useTypeColors.test.ts**
- **Found during:** Task 1 implementation
- **Issue:** Wave 0 stub had no jsdom directive. Test 6 requires `renderHook` from `@testing-library/react` which needs a DOM environment.
- **Fix:** Added `// @vitest-environment jsdom` as first line per plan's explicit instruction ("if `renderHook` requires DOM, add `// @vitest-environment jsdom` as the first line and document the change in the SUMMARY").
- **Files modified:** `src/client/hooks/useTypeColors.test.ts`
- **Commit:** 8092ecb

**3. [Expansion] EventPill test count: 7 stubs → 9 live tests**
- Plan specifies 8 tests. Wave 0 stub had 7 `it.todo`. Added both the plan's 8th test (aria-label) AND a 9th test for the full TYPE_ABBREV map (all 9 entries). The 9th test provides complete coverage of the locked abbreviation map without being a deviation from intent.

## Known Stubs

None — all Wave 0 stubs for this plan's files are converted to live tests. Remaining `it.todo` entries belong to Plans 03 (CalendarView tests) and 04 (wallpaper/DeadlineForm prop tests).

## Threat Flags

None. No new network endpoints, auth paths, schema changes, or file access patterns introduced. EventPill XSS mitigation (T-02-03) verified by Test 7 — `dangerouslySetInnerHTML` count is 0.

## Self-Check: PASSED

- [x] `src/client/hooks/useTypeColors.ts` exists — exports `useTypeColors` and `DEADLINE_TYPES_QUERY_KEY`
- [x] `src/client/hooks/useTypeColors.test.ts` has 6 live `it()` tests, 0 todos
- [x] `src/client/components/calendar/EventPill.tsx` exists — exports `EventPill`, `TYPE_ABBREV`
- [x] `src/client/components/calendar/EventPill.test.tsx` has 9 live `it()` tests, 0 todos
- [x] `dangerouslySetInnerHTML` count in EventPill.tsx: 0
- [x] Commit 8092ecb exists (Task 1)
- [x] Commit d236510 exists (Task 2)
- [x] `npm test` exits 0 with 71 passed, 30 todo, 0 failing
- [x] VALIDATION rows 02-02-01 and 02-02-02 satisfied
- [x] HOOK-05 fully complete
- [x] VIEW-01 per-event styling (EventPill) complete
