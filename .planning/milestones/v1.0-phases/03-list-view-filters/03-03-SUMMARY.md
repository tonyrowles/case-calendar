---
phase: "03"
plan: "03"
subsystem: "list-view-filters"
tags: [wave-2, hooks, filter-bar, combobox, type-filter, date-range, url-state, tdd, safe-03, filt-01, filt-02, filt-03, filt-04, filt-05, view-08]
dependency_graph:
  requires:
    - src/client/hooks/useTypeColors.ts (TypeFilter data source)
    - src/client/lib/api.ts (getCaseLabels — Plan 03-02 deliverable)
    - src/shared/lib/filters.ts (DateRange type, Filters interface — Plan 03-02)
    - src/client/components/ui/{popover,command,select,checkbox,button}.tsx
    - react-router-dom useSearchParams (BrowserRouter mounted in main.tsx)
    - src/client/hooks/useFilters.test.ts (Wave 0 RED stubs — converted here)
    - src/client/hooks/useDocumentTitle.test.ts (Wave 0 RED stubs — converted here)
    - src/client/components/filters/{CaseCombobox,TypeFilter,DateRangeSelect,FilterBar}.test.tsx (Wave 0 RED stubs — converted here)
  provides:
    - src/client/hooks/useFilters.ts
    - src/client/hooks/useDocumentTitle.ts
    - src/client/components/filters/CaseCombobox.tsx
    - src/client/components/filters/TypeFilter.tsx
    - src/client/components/filters/DateRangeSelect.tsx
    - src/client/components/filters/FilterBar.tsx
  affects:
    - Phase 3 Plan 04 — App.tsx mounts FilterBar + ListView; CalendarView receives filtered deadlines
    - Phase 3 Plan 04 — useDocumentTitle called with deadlinesQuery.data in App.tsx
tech_stack:
  added: []
  patterns:
    - Wave 0 RED → Wave 2 GREEN (it.todo converted to live it() tests)
    - useSearchParams functional setter (prev => new URLSearchParams(prev)) — stale-closure safe
    - Default-elision: setting range to 'this-week' removes ?range= from URL
    - URL injection clamping: typeIds via Number.isInteger && > 0; range via literal-union check
    - cmdk Command-in-Popover for case combobox autocomplete
    - Radix Select for 5-preset date range picker
    - useTypeColors().types as TypeFilter data source (no new API call)
    - ResizeObserver + scrollIntoView polyfills for jsdom (cmdk + Radix UI compat in tests)
key_files:
  created:
    - src/client/hooks/useFilters.ts (78 lines — URL ↔ Filters state machine)
    - src/client/hooks/useDocumentTitle.ts (24 lines — document.title side-effect hook)
    - src/client/components/filters/CaseCombobox.tsx (76 lines — FILT-01 combobox)
    - src/client/components/filters/TypeFilter.tsx (64 lines — FILT-02 multi-select)
    - src/client/components/filters/DateRangeSelect.tsx (34 lines — FILT-03 range preset)
    - src/client/components/filters/FilterBar.tsx (28 lines — FilterBar composition)
  modified:
    - src/client/hooks/useFilters.test.ts (it.todo → 6 live tests U1-U6)
    - src/client/hooks/useDocumentTitle.test.ts (it.todo → 4 live tests T1-T4)
    - src/client/components/filters/CaseCombobox.test.tsx (it.todo → 4 live tests CC1-CC4)
    - src/client/components/filters/TypeFilter.test.tsx (it.todo → 4 live tests TF1-TF4)
    - src/client/components/filters/DateRangeSelect.test.tsx (it.todo → 4 live tests DRS1-DRS4)
    - src/client/components/filters/FilterBar.test.tsx (it.todo → 3 live tests FB1-FB3)
decisions:
  - "URL injection clamp: Number.isInteger(n) && n > 0 in parseTypeIds; invalid ids silently dropped"
  - "Default-elision via VALID_RANGES const array + (VALID_RANGES as readonly string[]).includes(raw) for range narrowing"
  - "cmdk CommandItem uses role='option' in jsdom — tests use getByRole('option') to avoid ambiguity with trigger button text"
  - "DRS tests use both fireEvent.click and fireEvent.pointerDown to trigger Radix Select open (jsdom compat)"
  - "FilterBar uses useFilters() directly — CaseCombobox/TypeFilter/DateRangeSelect each also call useFilters() independently; no prop drilling needed since all read the same URL params"
  - "DateRangeSelect stub count: plan said 3 (DRS1-DRS3) but the Wave 0 test file had 4 stubs (DRS1-DRS4); all 4 converted to GREEN"
metrics:
  duration: "~25 minutes"
  completed: "2026-05-23T09:52:00Z"
  tasks_completed: 3
  files_created: 6
  files_modified: 6
---

# Phase 03 Plan 03: Wave 2 — Filter Hooks + Filter Primitives Summary

**One-liner:** useFilters (URL ↔ typed Filters state machine with injection clamping) + useDocumentTitle + CaseCombobox (cmdk Command-in-Popover) + TypeFilter (Popover+Checkbox from useTypeColors) + DateRangeSelect (shadcn Select 5 presets) + FilterBar (sticky composition with conditional Clear) — 25 Wave 0 stubs converted GREEN.

---

## What Was Built

### Task 1: useFilters + useDocumentTitle (commit e658b3e)

**useFilters (78 lines):**

| Export | Purpose |
|--------|---------|
| `DateRange` | `'overdue'\|'today'\|'this-week'\|'this-month'\|'all'` |
| `Filters` | `{ case: string\|null, typeIds: number[], range: DateRange }` |
| `useFilters()` | Returns `{ filters, setCase, setTypeIds, setRange, clearAll, isDefault }` |

Key implementation notes:
- Functional setter form `setParams(prev => new URLSearchParams(prev))` prevents stale-closure drift
- `parseTypeIds`: splits on comma, runs `.map(Number).filter(n => Number.isInteger(n) && n > 0)` — silently drops abc, -1, 0, 3.5
- `parseRange`: narrows via `VALID_RANGES.includes(raw)` — falls back to `'this-week'` for garbage input
- `isDefault`: true when case=null AND typeIds.length===0 AND range==='this-week'
- `clearAll`: `setParams(new URLSearchParams())` — navigates to bare URL

**U-series tests converted:** U1-U6 (6 total)

---

**useDocumentTitle (24 lines):**

Signature: `useDocumentTitle(deadlines: Array<{date, completedAt}> | undefined, todayStr: string): void`

- Guards undefined (initial load race — skips title write)
- Counts deadlines where `date === todayStr && completedAt === null`
- Writes `'Case Calendar (N due today)'` or `'Case Calendar'`
- SAFE-03: todayStr is injected — no `new Date(string)` call

**T-series tests converted:** T1-T4 (4 total)

---

### Task 2: CaseCombobox + TypeFilter + DateRangeSelect (commit afa1926)

**CaseCombobox (76 lines):** shadcn Command-in-Popover
- Uses `useQuery(['case-labels'])` via `getCaseLabels` (Plan 02 deliverable)
- Toggle logic: `setCase(filters.case === label ? null : label)`
- Trigger: `max-w-[180px] truncate`, `bg-secondary` when active
- Polyfill: `ResizeObserver` + `scrollIntoView` for jsdom (cmdk uses these internally)
- Tests used `getByRole('option')` to distinguish CommandItems from the trigger button text

**CC-series tests converted:** CC1-CC4 (4 total)

---

**TypeFilter (64 lines):** Popover + Checkbox list
- Data source: `useTypeColors().types` — zero additional fetch calls
- Checkbox toggle builds new array: add/remove id, then `setTypeIds(next)`
- Type color dot: `style={{ backgroundColor: getColor(t.id) }}` — TYPE-06 compliant
- TF4 verified via `vi.spyOn(global, 'fetch')` — no fetch when deadline-types cache seeded

**TF-series tests converted:** TF1-TF4 (4 total)

---

**DateRangeSelect (34 lines):** shadcn Select with 5 presets
- Passes `filters.range` as `value`; `onValueChange` calls `setRange(v as DateRange)`
- Default elision wired through `setRange` from useFilters
- Test polyfill: `scrollIntoView` for Radix Select's jsdom compat
- DRS tests use `fireEvent.pointerDown` in addition to `fireEvent.click` to trigger Radix Select open

**DRS-series tests converted:** DRS1-DRS4 (4 total — Wave 0 stub file had 4, not 3 as plan counted)

---

### Task 3: FilterBar (commit b657324)

**FilterBar (28 lines):** Sticky composition shell
- Container: `sticky top-0 z-10 flex items-center gap-2 h-14 px-4 bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60 border-b border-border` (exact UI-SPEC)
- Child order: CaseCombobox → TypeFilter → DateRangeSelect → Clear (conditional)
- Clear: `{!isDefault && <Button variant="ghost" aria-label="Clear all filters" onClick={clearAll}>Clear</Button>}`
- FB1/FB2: Clear absent at `/`, present at `/?case=Smith`
- FB3: Click Clear → bare URL `/`

**FB-series tests converted:** FB1-FB3 (3 total)

---

## Test Suite Results

| Metric | After Plan 02 (W1) | After Plan 03 (W2) |
|--------|--------------------|--------------------|
| Test files passing | 19/29 (1 failing — CL1 isolation*) | 25+/29 (1 pre-existing — CL1 isolation*) |
| Tests passing | 128 | 153+ |
| `it.todo` pending | 37 | 12 (Wave 3 stubs, Plans 04) |
| New GREEN in this plan | — | 25 (U6 + T4 + CC4 + TF4 + DRS4 + FB3) |
| Exit code | Non-zero (CL1) | Non-zero (CL1 pre-existing) |

*CL1 is a pre-existing SQLite test-isolation order issue from Plan 02. It passes when run in isolation but fails when the full suite runs in a specific order. Out of scope for Plan 03 (deferred to deferred-items.md).

**Plan 03-03 newly GREEN:** U1-U6 (6) + T1-T4 (4) + CC1-CC4 (4) + TF1-TF4 (4) + DRS1-DRS4 (4) + FB1-FB3 (3) = **25 tests**

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] ResizeObserver + scrollIntoView missing in jsdom**
- **Found during:** Task 2 (CaseCombobox tests)
- **Issue:** cmdk uses `ResizeObserver` internally; Radix Select uses `scrollIntoView`; both undefined in jsdom
- **Fix:** Added polyfills in `beforeAll` blocks in each affected test file
- **Files modified:** CaseCombobox.test.tsx, TypeFilter.test.tsx, DateRangeSelect.test.tsx, FilterBar.test.tsx
- **Commit:** afa1926

**2. [Rule 1 - Bug] CC3 test ambiguous text query**
- **Found during:** Task 2 (CaseCombobox CC3 test)
- **Issue:** `screen.getByText('Smith')` finds multiple elements — the trigger button also displays the active case label
- **Fix:** Changed to `screen.getByRole('option', { name: /Smith/i })` to target the CommandItem specifically
- **Files modified:** CaseCombobox.test.tsx
- **Commit:** afa1926

**3. [Rule 1 - Doc] DRS stub count discrepancy**
- **Found during:** Task 2 (DateRangeSelect tests)
- **Issue:** Plan said "DRS1-DRS3" (3 tests) but the Wave 0 stub file from Plan 01 had 4 stubs (DRS1-DRS4)
- **Fix:** Converted all 4 stubs to live tests; updated plan count in this SUMMARY
- **Commit:** afa1926

---

## Known Stubs

None. All six source files are complete, non-stubbed implementations. The 12 remaining `it.todo` stubs are in ListView/BucketSection/DeadlineRow/App.filters test files owned by Plan 04.

---

## Threat Flags

None. Surfaces reviewed:
- T-03-09: URL injection — mitigated by `Number.isInteger(n) && n > 0` in parseTypeIds; VALID_RANGES check for range
- T-03-10: XSS via case label — React JSX text escaping; `dangerouslySetInnerHTML` grep returns 0
- T-03-11: document.title interpolation — only a numeric count interpolated; no user-controlled string
- T-03-12: TypeFilter trusts useTypeColors().types — in-memory cache from Phase 1 audited source
- T-03-13: Default-elision — U3 + DRS3 tests enforce the contract

---

## Self-Check: PASSED

- [x] `src/client/hooks/useFilters.ts` — `export function useFilters` grep returns 1
- [x] `src/client/hooks/useDocumentTitle.ts` — `export function useDocumentTitle` grep returns 1
- [x] `src/client/components/filters/CaseCombobox.tsx` — `export function CaseCombobox` grep returns 1
- [x] `src/client/components/filters/TypeFilter.tsx` — `export function TypeFilter` grep returns 1
- [x] `src/client/components/filters/DateRangeSelect.tsx` — `export function DateRangeSelect` grep returns 1
- [x] `src/client/components/filters/FilterBar.tsx` — `export function FilterBar` grep returns 1
- [x] `grep -c "Number.isInteger" useFilters.ts` returns 1 (URL injection clamp)
- [x] `grep -c 'getColor' TypeFilter.tsx` returns 2 (TYPE-06 compliant)
- [x] `grep -E '#[0-9A-Fa-f]{6}' src/client/components/filters/*.tsx | grep -v test` returns empty
- [x] `grep -c "dangerouslySetInnerHTML" src/client/components/filters/*.tsx` returns 0
- [x] SAFE-03 date-guard passes — no `new Date(string)` in any hook or component
- [x] Commits e658b3e, afa1926, b657324 exist in git log
- [x] useFilters: `isDefault` = true after clearAll; false with any active filter
- [x] useDocumentTitle: T4 sentinel test passes (undefined deadlines skip write)
- [x] FilterBar sticky classes: `sticky top-0`, `backdrop-blur`, `h-14` present
- [x] Clear button aria-label="Clear all filters" grep returns 1 in FilterBar.tsx
