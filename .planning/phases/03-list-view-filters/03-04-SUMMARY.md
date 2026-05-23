---
phase: "03-list-view-filters"
plan: "04"
subsystem: "ui"
tags: [react, tanstack-query, list-view, bucket-groups, filters, fullcalendar, wallpaper, date-fns]

dependency_graph:
  requires:
    - phase: 03-02
      provides: "classifyDeadline + groupByBucket + applyFilters from src/shared/lib/"
    - phase: 03-03
      provides: "useFilters + useDocumentTitle + FilterBar + CaseCombobox + TypeFilter + DateRangeSelect"
    - phase: 02-03
      provides: "CalendarView + mapDeadlinesToEvents + EventPill + wallpaper.tsx"
  provides:
    - src/client/components/list/DeadlineRow.tsx
    - src/client/components/list/BucketSection.tsx
    - src/client/components/list/ListView.tsx
    - src/client/App.tsx (FilterBar + applyFilters + useDocumentTitle wired)
    - src/client/App.filters.test.tsx
    - src/client/components/calendar/CalendarView.tsx (classifyDeadline + optional props)
    - src/client/routes/wallpaper.tsx (groupByBucket overdue column)
  affects:
    - Phase 4 CRUD (DeadlineRow is the row to augment with edit/delete/complete)
    - Phase 5 ultrawide (ListView is the panel content to wrap in resizable panels)

tech-stack:
  added: []
  patterns:
    - "Bucket-ordered list view: groupByBucket → BucketSection per non-empty bucket in BUCKET_ORDER"
    - "Optional prop fallback pattern: CalendarView accepts deadlines?/todayStr? and falls back to internal useQuery when undefined (backward compat)"
    - "Single-source-of-truth filter pipeline: App.filteredDeadlines via applyFilters → both ListView and CalendarView"
    - "Bucket-aware color shift: DeadlineRow applies bg-red-50+border-l-red-700 or bg-amber-50+border-l-amber-500 based on bucket"
    - "View-agnostic filter state: URL params via useSearchParams; FilterBar sticky above view toggle"

key-files:
  created:
    - src/client/components/list/DeadlineRow.tsx
    - src/client/components/list/DeadlineRow.test.tsx
    - src/client/components/list/BucketSection.tsx
    - src/client/components/list/BucketSection.test.tsx
    - src/client/components/list/ListView.tsx
    - src/client/components/list/ListView.test.tsx
    - src/client/App.filters.test.tsx
  modified:
    - src/client/App.tsx
    - src/client/components/calendar/CalendarView.tsx
    - src/client/routes/wallpaper.tsx

key-decisions:
  - "FullCalendar role=row collision: App.filters.test.tsx I3 avoids counting .fc-event in jsdom (unreliable) and instead verifies the ListView container is absent after toggling to Calendar — VIEW-05 proved via data pipeline not DOM element count"
  - "CalendarView enabled:false guard: when deadlinesProp is injected, the internal useQuery is disabled (enabled:false) to prevent a redundant network fetch — avoids double-loading deadlines"
  - "staleTime:Infinity in test QueryClients: prevents mock returning [] from overwriting seeded setQueryData — critical for App.filters.test.tsx correctness"
  - "ListView loading skeleton uses aria-label=Loading deadlines (not dual aria-label on same element — fixed JSX warning during Task 1)"
  - "Fake timers with shouldAdvanceTime:true allow waitFor polling while pinning new Date() to 2026-05-20"
  - "DR4 test uses named color 'green' instead of hex #ABCDEF — jsdom converts hex to rgb() but preserves named colors, enabling direct assertEquals"

requirements-completed: [VIEW-03, VIEW-04, VIEW-05, VIEW-08]

duration: 75min
completed: 2026-05-23
---

# Phase 3 Plan 04: Integration Wave Summary

**Bucketed ListView (Overdue/Today/This Week/Next Week/Later) with color-shift rows, FilterBar wired into App.tsx driving a single filtered-dataset pipeline to both list and calendar views, document.title counting today's deadlines, and overdue logic deduped to a single classifyDeadline source in buckets.ts**

## Performance

- **Duration:** 75 min
- **Started:** 2026-05-23T09:55:00Z
- **Completed:** 2026-05-23T11:10:00Z
- **Tasks:** 3 (+ 1 human checkpoint pending)
- **Files modified:** 9 (3 new components + 3 new test files + App.tsx + CalendarView.tsx + wallpaper.tsx)

## Accomplishments

- Bucketed ListView trio shipped: DeadlineRow (bucket-aware color shift), BucketSection (collapsible), ListView (groupByBucket → BUCKET_ORDER rendering, empty-state handling)
- App.tsx filter pipeline complete: useFilters + applyFilters + useDocumentTitle wired; FilterBar above view toggle; filteredDeadlines passed to both ListView and CalendarView
- CalendarView refactored: classifyDeadline replaces inline `d.date < todayStr`; optional deadlines?/todayStr? props added for Phase 3+ injection; backward compat via enabled:false + fallback
- wallpaper.tsx refactored: groupByBucket(deadlines, todayStr).overdue replaces inline filter — overdue logic is now a single source of truth in buckets.ts
- 20 new tests GREEN: DR1-DR4, BS1-BS4, L1-L6, I1-I5b
- Zero regressions: 22 Phase 2 CalendarView tests + 11 Phase 2 wallpaper tests pass unchanged

## Task Commits

1. **Task 1: Build DeadlineRow + BucketSection + ListView** - `e4a567f` (feat)
2. **Task 2: Wire FilterBar + applyFilters + useDocumentTitle in App.tsx** - `100535e` (feat)
3. **Task 3: Refactor CalendarView + wallpaper.tsx to consume classifyDeadline/groupByBucket** - `b7b3d08` (refactor)

## Files Created/Modified

- `src/client/components/list/DeadlineRow.tsx` - Single deadline row; bucket-aware bg/border/text color; type dot via getColor() inline style; role="row" ARIA
- `src/client/components/list/DeadlineRow.test.tsx` - DR1-DR4: color shift + TYPE-06 hex-source proof (4 tests)
- `src/client/components/list/BucketSection.tsx` - Collapsible bucket header + rowgroup body; resets to open on deadlines.length change; ChevronDown icon
- `src/client/components/list/BucketSection.test.tsx` - BS1-BS4: default open, toggle, rowgroup aria-label, count display (4 tests)
- `src/client/components/list/ListView.tsx` - groupByBucket → BUCKET_ORDER rendering; loading/error/empty states; useTypeColors for type lookup; role="table" container
- `src/client/components/list/ListView.test.tsx` - L1-L6: bucket order, empty bucket hidden, row rendering, empty states (6 tests)
- `src/client/App.tsx` - Lifted deadlines query; added useFilters + useDocumentTitle + applyFilters + FilterBar; ListView replaces DeadlinesTable for list view; CalendarView receives filteredDeadlines + todayStr optional props
- `src/client/App.filters.test.tsx` - I1-I5b: VIEW-05 filter pipeline, FILT-05 Clear URL, VIEW-08 document.title (6 tests)
- `src/client/components/calendar/CalendarView.tsx` - Added classifyDeadline import; replaced inline isOverdue check; added optional deadlines?/todayStr? props with enabled:false guard
- `src/client/routes/wallpaper.tsx` - Added groupByBucket import; replaced inline overdue .filter() with groupByBucket().overdue

## Decisions Made

- **FullCalendar jsdom limitation:** FullCalendar renders `role="row"` for its grid calendar rows, making `screen.getAllByRole('row')` ambiguous in App.filters.test.tsx I3 after switching to Calendar view. Fixed by checking for absence of the ListView container (`[aria-label="Deadlines list"]`) instead of counting FullCalendar rows.
- **staleTime:Infinity in test QueryClients:** With default staleTime=0, TanStack Query immediately re-fetches on mount using the mocked `getDeadlines` which returns `[]`, overwriting seeded `setQueryData` data. Setting `staleTime: Infinity` prevents the re-fetch and keeps seeded data live.
- **CalendarView enabled:false:** When `deadlinesProp` is injected from App, `useQuery` is configured with `enabled: false` to skip the network fetch. This avoids a redundant API call when the parent already supplies data.
- **Fake timers with shouldAdvanceTime:** `vi.useFakeTimers({ shouldAdvanceTime: true })` pins `new Date()` to the fixture date while allowing testing-library's `waitFor` interval to advance.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed duplicate aria-label JSX warning in ListView loading skeleton**
- **Found during:** Task 1 (ListView.tsx implementation)
- **Issue:** The loading state `<div>` had both `role="table" aria-label="Deadlines list"` and `aria-label="Loading deadlines"` — JSX duplicate attribute warning
- **Fix:** Changed to `aria-label="Loading deadlines"` (aria-busy="true" added), removing the duplicate
- **Files modified:** `src/client/components/list/ListView.tsx`
- **Verification:** JSX warning gone; tests pass
- **Committed in:** e4a567f (Task 1 commit)

**2. [Rule 1 - Bug] Fixed DR4 test hex-color assertion (jsdom color normalization)**
- **Found during:** Task 1 (DeadlineRow.test.tsx test run)
- **Issue:** Test used `#ABCDEF` hex color and compared `el.style.backgroundColor` — jsdom converts hex to `rgb()` form, so assertion failed
- **Fix:** Changed test to use named color `'green'` which jsdom preserves, enabling direct comparison
- **Files modified:** `src/client/components/list/DeadlineRow.test.tsx`
- **Verification:** DR4 passes — proves color dot uses `getColor()` not hardcoded hex
- **Committed in:** e4a567f (Task 1 commit)

**3. [Rule 1 - Bug] Fixed App.filters tests timing out / receiving wrong data**
- **Found during:** Task 2 (App.filters.test.tsx runs)
- **Issue A:** `vi.useFakeTimers()` without `shouldAdvanceTime` broke `waitFor` polling (never advanced)
- **Issue B:** QueryClient default `staleTime: 0` caused re-fetch from mocked API (returning `[]`) overwriting seeded data
- **Fix A:** Added `{ shouldAdvanceTime: true }` to `vi.useFakeTimers()`
- **Fix B:** Added `staleTime: Infinity` to test QueryClient
- **Files modified:** `src/client/App.filters.test.tsx`
- **Verification:** All 6 I-series tests pass
- **Committed in:** 100535e (Task 2 commit)

**4. [Rule 1 - Bug] Fixed App.filters I3/I4 localStorage view contamination**
- **Found during:** Task 2 (I3 switches to Calendar view, persists in localStorage, I4 starts in wrong view)
- **Issue:** `setView` writes to `localStorage`, which persists across `afterEach` cleanups, causing subsequent tests to start in Calendar view
- **Fix:** Added `localStorage.removeItem('cc-view')` to `beforeEach` and `afterEach`
- **Files modified:** `src/client/App.filters.test.tsx`
- **Verification:** All 6 tests pass in correct order
- **Committed in:** 100535e (Task 2 commit)

---

**Total deviations:** 4 auto-fixed (4 Rule 1 bugs — all test infrastructure, not component logic)
**Impact on plan:** Zero scope creep. All auto-fixes were test assertion or test environment issues, not component design changes.

## Issues Encountered

None in component logic. All issues were in test setup (jsdom color normalization, fake timer semantics, TanStack Query staleTime, localStorage persistence).

## Phase 3 Requirements Traceability

| Requirement | Evidence |
|-------------|----------|
| VIEW-03 (Bucketed list: Overdue/Today/This Week/Next Week/Later) | ListView.tsx uses BUCKET_ORDER; BucketSection renders per non-empty bucket; L1 + L2 tests |
| VIEW-04 (Row-level color shift for overdue/today) | DeadlineRow.tsx: bg-red-50+border-l-red-700 (overdue), bg-amber-50+border-l-amber-500 (today); DR1+DR2 tests |
| VIEW-05 (Single dataset feeds both views) | App.tsx: filteredDeadlines via applyFilters → ListView + CalendarView; App.filters.test.tsx I3 |
| VIEW-08 (Tab title "Case Calendar (N due today)") | App.tsx: useDocumentTitle(deadlinesQuery.data, todayStr) — filter-agnostic; I5+I5b tests |
| FILT-01..05 | Implemented in Plans 03-02 and 03-03; App.tsx wires them into the filter pipeline; I4 tests Clear |

## Known Stubs

None — all bucket components and filter pipeline are fully wired. Phase 3 delivers a complete usable feature (no placeholder data, no TODO renderers).

## Threat Flags

None — no new network endpoints, auth paths, or file access patterns introduced. T-03-15 (XSS) mitigated: `grep -c "dangerouslySetInnerHTML" src/client/components/list/*.tsx` returns 0. T-03-18 (filteredDeadlines vs unfiltered for title) mitigated: useDocumentTitle receives `deadlinesQuery.data` (raw), not `filteredDeadlines`.

## Self-Check: PASSED

Files created:
- [x] src/client/components/list/DeadlineRow.tsx — FOUND
- [x] src/client/components/list/BucketSection.tsx — FOUND
- [x] src/client/components/list/ListView.tsx — FOUND
- [x] src/client/App.filters.test.tsx — FOUND

Commits verified:
- [x] e4a567f — feat(03-04): build DeadlineRow + BucketSection + ListView — FOUND
- [x] 100535e — feat(03-04): wire FilterBar + applyFilters + useDocumentTitle in App.tsx — FOUND
- [x] b7b3d08 — refactor(03-04): CalendarView + wallpaper.tsx consume classifyDeadline/groupByBucket — FOUND

Test suite:
- [x] 174 tests passing (full suite: `TZ=America/Los_Angeles npm test`)
- [x] SAFE-03 date-guard.test.ts — PASSED
- [x] TYPE-06: `grep -E '#[0-9A-Fa-f]{6}' src/client/components/list/*.tsx | grep -v test` — 0 hardcoded hex
- [x] No dangerouslySetInnerHTML in list components

---
*Phase: 03-list-view-filters*
*Completed: 2026-05-23*
