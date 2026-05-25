---
phase: 02-calendar-view
reviewed: 2026-05-22T12:00:00Z
depth: standard
iteration: 2
files_reviewed: 15
files_reviewed_list:
  - src/client/App.tsx
  - src/client/DeadlineForm.test.tsx
  - src/client/components/DeadlineForm.tsx
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/calendar/CalendarView.test.tsx
  - src/client/components/calendar/EventPill.tsx
  - src/client/components/calendar/EventPill.test.tsx
  - src/client/components/calendar/EventPopover.tsx
  - src/client/components/calendar/calendar.css
  - src/client/hooks/useTypeColors.ts
  - src/client/hooks/useTypeColors.test.ts
  - src/client/main.tsx
  - src/client/routes/wallpaper.tsx
  - src/client/routes/wallpaper.test.tsx
  - tests/date-guard.test.ts
findings:
  critical: 0
  warning: 0
  info: 4
  total: 4
status: clean
---

# Phase 02: Code Review Report (Iteration 2)

**Reviewed:** 2026-05-22T12:00:00Z
**Depth:** standard
**Files Reviewed:** 15
**Iteration:** 2 (re-review after fix loop)
**Status:** clean

## Summary

All 7 iter-1 fixes confirmed applied and correct. No regressions introduced by any fix commit. No Critical or Warning findings remain.

Fixes verified:
- CR-01: `React.JSX.Element` return type in `wallpaper.tsx` — confirmed at line 29.
- CR-02: Midnight race in `days` useMemo — `todayRef` captures a single `new Date()` via `useMemo([])`; `days` derives from `todayRef` via `new Date(todayRef)` (Date clone, not a string arg — SAFE-03 compliant).
- WR-01: Dead `onClose` prop removed from `EventPopoverProps` and its call site in `CalendarView`.
- WR-02: Combined `deadlinesQuery.isLoading || typesLoading` and `isError || typesError` guards added to `WallpaperView`.
- WR-03: Duplicate `deadline-types` subscription eliminated; `typesById` now sourced exclusively from `useTypeColors()`, which was extended to expose `types` and `typesById` from its return value.
- WR-04: `aria-labelledby="event-popover-title"` replaced with static `aria-label="Event details"` on `PopoverContent`.
- WR-05: `onDismiss` in `CalendarView`'s `ErrorBanner` wired to `deadlinesQuery.refetch()`.

Safety invariants remain intact: SAFE-01/02 (date strings passed verbatim through FullCalendar as `allDay` events — no UTC shift), SAFE-03 (no raw `new Date(string)` outside `src/shared/lib/date.ts`), TYPE-06 (no hardcoded type-color hex beyond the two declared constants — `OVERDUE_BORDER_COLOR` and the `FALLBACK_COLOR`). No `dangerouslySetInnerHTML`. No external network calls. No hardcoded secrets.

Three pre-existing Info items from iter-1 were not fixed (they were advisory). One new Info item was discovered as a side-effect of the WR-04 fix (orphaned `id` attribute).

---

## Info

### IN-01: Hardcoded `color: '#fff'` in `EventPopover` Badge style

**File:** `src/client/components/calendar/EventPopover.tsx:34`
**Issue:** `color: '#fff'` is a hardcoded hex value. Every other color-related value in the codebase uses a CSS custom property or Tailwind token. If the app gains dark-mode-capable badge styling, this text will be invisible on dark badge backgrounds.
**Fix:**
```tsx
<Badge style={{ backgroundColor: getColor(event.typeId) }} className="text-white">
```

---

### IN-02: `getColor` recreated on every render — not wrapped in `useCallback`

**File:** `src/client/hooks/useTypeColors.ts:47`
**Issue:** `getColor` is a plain function literal inside `useTypeColors`. It receives a new reference on every render. `CalendarView` passes it to FullCalendar's `eventContent` prop; FullCalendar uses referential equality to decide whether to re-render event pills. An unstable `getColor` reference causes FullCalendar to re-render all event pills on every parent render, even when color data has not changed.
**Fix:**
```ts
import { useMemo, useRef, useCallback } from 'react'

const getColor = useCallback((typeId: number): string => {
  const color = colors.get(typeId)
  if (!color) {
    if (!warned.current.has(typeId)) {
      console.warn(`useTypeColors: typeId ${typeId} not in map, using fallback`)
      warned.current.add(typeId)
    }
    return FALLBACK_COLOR
  }
  return color
}, [colors])
```

---

### IN-03: Redundant `= {}` default parameter on `DeadlineForm`

**File:** `src/client/components/DeadlineForm.tsx:37`
**Issue:** `export function DeadlineForm({ selectedDate }: DeadlineFormProps = {})` — the `= {}` default is unreachable in React (components are always called with at least `{}` as props). `selectedDate` is already typed as optional (`selectedDate?: string`). The default adds noise without providing any guard.
**Fix:**
```tsx
export function DeadlineForm({ selectedDate }: DeadlineFormProps) {
```

---

### IN-04: Orphaned `id="event-popover-title"` left on `EventPopover` h3 after WR-04 fix

**File:** `src/client/components/calendar/EventPopover.tsx:28`
**Issue:** The `h3` carries `id="event-popover-title"`. This `id` was the target of the now-removed `aria-labelledby="event-popover-title"` attribute on `PopoverContent` (fixed in WR-04). The `id` is now unreferenced anywhere in the codebase — dead markup. No functional impact, but it is misleading to future maintainers who will see an `id` with no corresponding consumer.
**Fix:** Remove the `id` attribute from the `h3`:
```tsx
<h3
  className="text-sm font-semibold text-foreground mb-1"
>
  {event.caseLabel}
</h3>
```

---

_Reviewed: 2026-05-22T12:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
_Iteration: 2_
