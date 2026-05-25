---
phase: "04"
plan: "03"
subsystem: "client-mutations-completions"
tags: [crud, mutations, forms, completions, calendar, wallpaper, filters]
dependency_graph:
  requires: ["04-01", "04-02"]
  provides: ["client-edit-delete", "show-completed-filter", "calendar-completed-ui"]
  affects: ["App.tsx", "DeadlineForm", "ListView", "CalendarView", "FilterBar", "wallpaper"]
tech_stack:
  added: []
  patterns:
    - "TanStack Query useMutation pessimistic UX (CRUD-02 compliant)"
    - "Dual-mode React form with prevDeadlineIdRef to avoid selectedDate clobber"
    - "2-step delete confirm state machine (idle→confirm→executing) with 8s timeout"
    - "URL param default-elision (?completed absent=false, present=1=true)"
    - "FullCalendar eventClassNames + .fc-completed CSS for completed event styling"
    - "completedAt != null (double-equals) for backward compat with older test fixtures"
key_files:
  created:
    - src/client/hooks/useDeadlineMutations.ts
  modified:
    - src/client/lib/api.ts
    - src/client/components/DeadlineForm.tsx
    - src/client/components/DeadlineForm.edit.test.tsx
    - src/client/components/list/DeadlineRow.tsx
    - src/client/components/list/DeadlineRow.delete.test.tsx
    - src/client/components/list/DeadlineRow.checkbox.test.tsx
    - src/client/components/list/BucketSection.tsx
    - src/client/components/list/BucketSection.test.tsx
    - src/client/components/list/ListView.tsx
    - src/client/components/filters/FilterBar.tsx
    - src/client/components/filters/FilterBar.showCompleted.test.tsx
    - src/client/components/calendar/CalendarView.tsx
    - src/client/components/calendar/CalendarView.test.tsx
    - src/client/components/calendar/EventPill.tsx
    - src/client/components/calendar/calendar.css
    - src/client/hooks/useFilters.ts
    - src/client/routes/wallpaper.tsx
    - src/client/routes/wallpaper.test.tsx
    - src/client/App.tsx
    - src/shared/lib/filters.ts
    - src/shared/lib/filters.showCompleted.test.ts
decisions:
  - "prevDeadlineIdRef tracks previous deadline.id to prevent useEffect([deadline?.id]) from resetting form on initial mount when deadline=null — avoids clobbering selectedDate useEffect"
  - "mapDeadlinesToEvents no longer filters completed deadlines; applyFilters is the single source of truth for showCompleted filtering — completed deadlines pass through with completedAt in extendedProps"
  - "completedAt != null (double-equals) in EventPill handles both null and undefined — backward compat with Phase 2/3 tests that don't pass completedAt in extendedProps"
  - "wallpaper useSearchParams reads ?completed=1 independently of FilterBar/useFilters — wallpaper is a separate route with its own URL state"
metrics:
  duration: "~4 hours (includes context continuation)"
  completed: "2026-05-23T18:53:00Z"
  tasks: 3
  files_changed: 21
---

# Phase 04 Plan 03: Client Mutations + Dual-Mode Form + Completions Summary

**One-liner:** Full CRUD client layer — `updateDeadline`/`deleteDeadline` API helpers, `useDeadlineMutations` hook, dual-mode `DeadlineForm` (create+edit), `DeadlineRow` with Checkbox+2-step Delete+completed styling, `showCompleted` URL param filter plumbed through `applyFilters`/`useFilters`/`FilterBar`/`CalendarView`/`EventPill`/`wallpaper`.

## Tasks

| # | Task | Commit | Status |
|---|------|--------|--------|
| 1 | API helpers + useDeadlineMutations + dual-mode DeadlineForm | 62784a7 | Done |
| 2 | DeadlineRow Checkbox + 2-step Delete + completed styling + ListView props | c81e791 | Done |
| 3 | Show-completed plumbing — Switch, applyFilters, calendar/wallpaper wiring | 4680cd2 | Done |

## What Was Built

### Task 1: API helpers + useDeadlineMutations + dual-mode DeadlineForm

- `src/client/lib/api.ts`: Added `updateDeadline(id, patch)` (PATCH with 4xx error body parsing) and `deleteDeadline(id)` (DELETE with non-2xx throw)
- `src/client/hooks/useDeadlineMutations.ts`: Centralized `useMutation` for update/remove; both invalidate `['deadlines']` AND `['case-labels']`; pessimistic UX (no optimistic updates, CRUD-02 compliant)
- `src/client/components/DeadlineForm.tsx`: Added `deadline?`, `onCancel?`, `onSuccess?` props; `isEdit = deadline != null`; `prevDeadlineIdRef` tracks previous id to avoid clobbering `selectedDate` effect on initial mount; edit mode shows "Save Changes" + "Cancel" buttons; `onSubmit` routes to PATCH vs POST based on `isEdit`
- `src/client/components/DeadlineForm.edit.test.tsx`: Flipped 5 `it.todo` stubs to 11 live tests covering: "Edit Deadline" heading, "(editing)" badge, field prefill, button variants, Cancel callback, edit→create transition, PATCH triggered on save, pessimistic error retention

### Task 2: DeadlineRow Checkbox + 2-step Delete + completed styling

- `src/client/components/list/DeadlineRow.tsx`: Rewritten with new props (`onRowClick?`, `onComplete?`, `onDelete?`, `selectedDeadlineId?`); `type DeleteStep = 'idle' | 'confirm' | 'executing'`; 8-second timeout auto-resets to idle; Escape key handler scoped to non-idle; `group` + `group-hover:opacity-100` for hover-only Delete; `Checkbox` with `e.stopPropagation()`; `opacity-50` + `line-through` when completed; `data-completed` attribute
- `src/client/components/list/BucketSection.tsx` / `ListView.tsx`: Threaded all new props through to `DeadlineRow`
- `src/client/components/list/DeadlineRow.delete.test.tsx`: Flipped 6 todos to 7 live tests
- `src/client/components/list/DeadlineRow.checkbox.test.tsx`: Flipped 5 todos to 10 live tests

### Task 3: Show-completed plumbing

- `src/shared/lib/filters.ts`: Added `showCompleted: boolean` to `Filters`; `applyFilters` skips completed deadlines unless `filters.showCompleted` (T-04-03-01 semantics)
- `src/client/hooks/useFilters.ts`: Derives `showCompleted` from `params.get('completed') === '1'` (strict); `setShowCompleted` uses default-elision (absent when false, `?completed=1` when true); `isDefault` requires `showCompleted === false`
- `src/client/components/filters/FilterBar.tsx`: Added shadcn `Switch` with `id="show-completed"`, `aria-label="Show completed deadlines"`, `checked={filters.showCompleted}`, `onCheckedChange={setShowCompleted}`; label `htmlFor="show-completed"` wired
- `src/client/components/calendar/CalendarView.tsx`: `mapDeadlinesToEvents` no longer filters completed — threads `completedAt` into `extendedProps`; `eventClassNames` adds `fc-completed` class; `onEventClick` prop added
- `src/client/components/calendar/EventPill.tsx`: `isCompleted = completedAt != null` (double-equals for backward compat); prepends `✓` span; `line-through` on case label; aria-label appends `' — completed'`
- `src/client/components/calendar/calendar.css`: `.fc-completed .fc-event-main { opacity: 0.5; }`
- `src/client/routes/wallpaper.tsx`: `useSearchParams` reads `?completed=1` independently; `byDay` filter respects `showCompleted`; overdue column unchanged (groupByBucket already excludes completed); `WallpaperPill` shows `opacity-50` + `line-through` for completed
- `src/client/App.tsx`: `selectedDeadlineId` state, `useDeadlineMutations`, `selectedDeadline` memo, all wired to `DeadlineForm`/`ListView`/`CalendarView`

## Test Results

All 247 tests pass, 0 failures.

Stubs flipped to live tests this plan:
- `DeadlineForm.edit.test.tsx`: 5 todos → 11 live
- `DeadlineRow.delete.test.tsx`: 6 todos → 7 live
- `DeadlineRow.checkbox.test.tsx`: 5 todos → 10 live
- `filters.showCompleted.test.ts`: 3 todos → 6 live (all new)
- `FilterBar.showCompleted.test.tsx`: 4 todos → 7 live (all new)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] EventPill completedAt undefined backward compat**
- **Found during:** Task 3 — EventPill.test.tsx failures
- **Issue:** Existing Phase 2/3 test fixtures don't include `completedAt` in `extendedProps`, so it arrives as `undefined`. Changed `completedAt !== null` to `completedAt != null` (double-equals) so `undefined` is also treated as "not completed."
- **Files modified:** `src/client/components/calendar/EventPill.tsx`
- **Commit:** 4680cd2

**2. [Rule 1 - Bug] CalendarView M6 test updated for Phase 4 behavior change**
- **Found during:** Task 3 — CalendarView.test.tsx M6 failure
- **Issue:** M6 tested that `mapDeadlinesToEvents` filters out `completedAt !== null` deadlines. Phase 4 deliberately removed that filter (moved to `applyFilters`). Test needed to reflect new behavior: includes both deadlines, `completedAt` threaded into `extendedProps`.
- **Files modified:** `src/client/components/calendar/CalendarView.test.tsx`
- **Commit:** 4680cd2

**3. [Rule 1 - Bug] wallpaper.test.tsx MemoryRouter wrapper**
- **Found during:** Task 3 — all 11 wallpaper tests failed with "useLocation() may be used only in the context of a Router component"
- **Issue:** `wallpaper.tsx` gained `useSearchParams()` in Task 3, requiring a Router context. The existing `renderWithQuery` helper in `wallpaper.test.tsx` had no Router wrapper.
- **Fix:** Added `import { MemoryRouter } from 'react-router-dom'` and wrapped `renderWithQuery` in `<MemoryRouter initialEntries={[initialPath]}>`.
- **Files modified:** `src/client/routes/wallpaper.test.tsx`
- **Commit:** 4680cd2

**4. [Rule 1 - Bug] BucketSection test ambiguous button query**
- **Found during:** Task 2 — BucketSection.test.tsx BS1/BS2 failures
- **Issue:** `screen.getByRole('button')` became ambiguous — `DeadlineRow` now has a Delete `<button>` alongside the BucketSection toggle button.
- **Fix:** Changed to `screen.getByRole('button', { expanded: true })` to target the specific toggle button via its `aria-expanded` attribute.
- **Files modified:** `src/client/components/list/BucketSection.test.tsx`
- **Commit:** c81e791

**5. [Rule 1 - Bug] DeadlineForm initial mount clobber**
- **Found during:** Task 1 — Phase 1 `DeadlineForm.test.tsx` selectedDate focus test failing
- **Issue:** New `useEffect([deadline?.id])` was calling `reset()` on initial mount when `deadline=null`, clobbering the `selectedDate` useEffect that had already called `setValue`+`setFocus`.
- **Fix:** Added `prevDeadlineIdRef` to track previous `deadline?.id`. The reset-to-empty path only fires when `prevId !== undefined && currentId === undefined` (actual edit→create transition). On initial mount with `deadline=null` and no prior edit: no-op.
- **Files modified:** `src/client/components/DeadlineForm.tsx`
- **Commit:** 62784a7

## Known Stubs

None — all features are fully wired. Completed state flows from DB through API through `useDeadlineMutations` through `ListView`/`CalendarView`/`wallpaper` to rendering.

## Threat Flags

None — no new network endpoints, auth paths, or schema changes introduced. This plan wired existing API endpoints to client mutations.

## Self-Check: PASSED

- Task 1 commit 62784a7: FOUND
- Task 2 commit c81e791: FOUND
- Task 3 commit 4680cd2: FOUND
- src/client/hooks/useDeadlineMutations.ts: EXISTS
- src/client/components/list/DeadlineRow.tsx: EXISTS (modified)
- src/shared/lib/filters.ts: EXISTS (modified)
- All 247 tests: PASS
