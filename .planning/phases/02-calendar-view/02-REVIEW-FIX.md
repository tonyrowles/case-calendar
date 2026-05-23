---
phase: 02-calendar-view
fixed_at: 2026-05-22T23:52:30Z
review_path: .planning/phases/02-calendar-view/02-REVIEW.md
iteration: 1
findings_in_scope: 7
fixed: 7
skipped: 0
status: all_fixed
---

# Phase 02: Code Review Fix Report

**Fixed at:** 2026-05-22T23:52:30Z
**Source review:** .planning/phases/02-calendar-view/02-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 7 (2 Critical + 5 Warning; Info excluded per fix_scope)
- Fixed: 7
- Skipped: 0

## Fixed Issues

### CR-01: Deprecated `JSX.Element` return type in `wallpaper.tsx`

**Files modified:** `src/client/routes/wallpaper.tsx`
**Commit:** 5ef834c
**Applied fix:** Changed `export function WallpaperView(): JSX.Element` to `export function WallpaperView(): React.JSX.Element` to use the non-ambient, correctly-scoped React 19 / TypeScript 5.8+ type.

---

### CR-02: Midnight race — `days` useMemo calls `new Date()` independently of `todayStr`

**Files modified:** `src/client/routes/wallpaper.tsx`
**Commit:** cd39a45
**Applied fix:** Replaced the bare `const today = new Date()` + separate `new Date()` calls inside the useMemo with a single `const todayRef = useMemo(() => new Date(), [])` captured at mount time. Both `todayStr` and `days` now derive from `todayRef`, eliminating the midnight divergence window.

---

### WR-01: `onClose` prop declared in `EventPopoverProps` but never used inside `EventPopover`

**Files modified:** `src/client/components/calendar/EventPopover.tsx`, `src/client/components/calendar/CalendarView.tsx`
**Commit:** 1aeea5e
**Applied fix:** Applied Option B — removed `onClose: () => void` from the `EventPopoverProps` interface and removed the corresponding `onClose={() => setPopoverOpen(false)}` prop from the call site in `CalendarView`. The popover already closes via Radix UI's `onOpenChange` when clicking outside; no close button is needed.

---

### WR-02: `WallpaperView` silently renders stale/empty data when `typesQuery` is loading or errors

**Files modified:** `src/client/routes/wallpaper.tsx`
**Commit:** 1bc423f
**Applied fix:** Added a combined loading and error guard before the main `return` that checks both `deadlinesQuery` and `typesQuery` (via destructured `typesLoading`/`typesError` from `useTypeColors`). Loading returns an animated skeleton; error returns a plain red error message.

---

### WR-03: Duplicate `deadline-types` query subscription in `CalendarView` and `WallpaperView`

**Files modified:** `src/client/hooks/useTypeColors.ts`, `src/client/components/calendar/CalendarView.tsx`, `src/client/routes/wallpaper.tsx`
**Commit:** 9e90f8b
**Applied fix:** Extended `useTypeColors` to expose `types: DeadlineType[]` and `typesById: Map<number, DeadlineType>` (computed from the single internal query) and updated `UseTypeColorsResult` accordingly. Both `CalendarView` and `WallpaperView` now destructure `typesById` directly from `useTypeColors()` and no longer declare their own `useQuery(['deadline-types'])` calls. The `getDeadlineTypes` import was also removed from both component files. All 105 tests continue to pass.

---

### WR-04: `aria-labelledby="event-popover-title"` references an element that may not be in the DOM

**Files modified:** `src/client/components/calendar/CalendarView.tsx`
**Commit:** 24b1eb1
**Applied fix:** Replaced `aria-labelledby="event-popover-title"` with `aria-label="Event details"` on the `PopoverContent` element. The static label is always present regardless of whether `selectedEvent` is populated, eliminating the stale reference risk.

---

### WR-05: `CalendarView` error banner's `onDismiss` is a permanent no-op

**Files modified:** `src/client/components/calendar/CalendarView.tsx`
**Commit:** 71f689b
**Applied fix:** Changed `onDismiss={() => {}}` to `onDismiss={() => deadlinesQuery.refetch()}`. Dismissing the error banner now triggers a refetch; if it succeeds the query transitions to success state and the banner unmounts. If it fails again the banner reappears with accurate state.

---

_Fixed: 2026-05-22T23:52:30Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
