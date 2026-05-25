---
phase: 02-calendar-view
reviewed: 2026-05-22T00:00:00Z
depth: standard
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
  critical: 2
  warning: 5
  info: 3
  total: 10
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-05-22
**Depth:** standard
**Files Reviewed:** 15
**Status:** issues_found

## Summary

Phase 2 adds FullCalendar month view, the `/wallpaper` route, `useTypeColors` hook, view toggle, and `dateClick → form prefill`. The safety invariants SAFE-01 through SAFE-03 and TYPE-06 are largely honored. Date strings are passed verbatim through FullCalendar as `allDay` events (no UTC shift). No `dangerouslySetInnerHTML` usage. No external network calls. No hardcoded type-color hex outside the two explicitly allowed constants.

Two blockers are present: a deprecated global `JSX.Element` return type in `wallpaper.tsx` that will break under strict React 19 / TypeScript 5.8+ configs, and a silent data-corruption window in `WallpaperView` where the `days` useMemo calls `new Date()` independently of `todayStr`, making them potentially diverge at midnight. Five warnings cover: a dead `onClose` prop in `EventPopover`, a missing error/loading state for the types query in `WallpaperView`, duplicate `deadline-types` query subscriptions in both `CalendarView` and `WallpaperView`, an `aria-labelledby` reference that may briefly point to a non-existent element, and a no-op `onDismiss` in `CalendarView`'s error banner.

---

## Critical Issues

### CR-01: Deprecated `JSX.Element` return type in `wallpaper.tsx`

**File:** `src/client/routes/wallpaper.tsx:29`
**Issue:** `WallpaperView` is declared as returning `JSX.Element` (the global namespace form). Under TypeScript 5.8+ with `"jsx": "react-jsx"` and strict mode, the global `JSX` namespace is no longer ambient — `JSX.Element` resolves to `any` or causes a type error depending on tsconfig. All other components in the codebase correctly use `React.JSX.Element`. This is a type correctness regression that silently widens the return type.

**Fix:**
```tsx
// Before
export function WallpaperView(): JSX.Element {

// After
export function WallpaperView(): React.JSX.Element {
```

---

### CR-02: Midnight race — `days` useMemo calls `new Date()` independently of `todayStr`

**File:** `src/client/routes/wallpaper.tsx:52-58`
**Issue:** `todayStr` is computed via `toISODateString(new Date())` at render time (line 49). The `days` useMemo is gated on `[todayStr]` (line 58), but its callback also calls `new Date()` fresh (line 54) to compute each day's offset. If the component first renders at 23:59:59 computing `todayStr = "2026-05-22"`, and the useMemo callback runs after midnight at 00:00:01, every `new Date()` inside returns May 23 — so `days[0]` becomes `"2026-05-23"` while `todayStr` is still `"2026-05-22"`. The overdue column then uses the stale `todayStr` while the day columns are shifted one day forward, placing today's deadline in the wrong column and displaying the wrong 14-day window until the next render.

More subtly: even in the non-midnight case, `today` (line 48) and the `new Date()` calls inside the useMemo (line 54) are separate object creations. They are consistent within a single synchronous render but the dependency on `todayStr` as the cache key rather than pinning the inner calls to a single captured `Date` is fragile.

**Fix:** Capture a single `new Date()` and derive both `todayStr` and `days` from it:
```tsx
// At render time — one clock read
const todayRef = useMemo(() => new Date(), [])  // stable for the component lifetime; re-mount to refresh
const todayStr = toISODateString(todayRef)

const days = useMemo((): string[] => {
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date(todayRef)   // clone from the captured ref
    d.setDate(d.getDate() + i)
    return toISODateString(d)
  })
}, [todayRef])
```

If wallpaper must refresh intra-day, a `useEffect` with a daily interval is needed regardless — the current code already has this gap.

---

## Warnings

### WR-01: `onClose` prop declared in `EventPopoverProps` but never used inside `EventPopover`

**File:** `src/client/components/calendar/EventPopover.tsx:17,20`
**Issue:** `onClose: () => void` is part of the public `EventPopoverProps` interface and is destructured in the function signature at line 20 (`{ event, getColor }` — `onClose` is silently dropped). The popover has no close button and never calls `onClose`. Callers (like `CalendarView`) pass it expecting it to be usable, but it is a dead wire. If a keyboard user navigates into the popover and expects an explicit close action, none exists inside the component.

**Fix:** Either render a close button that calls `onClose`, or remove `onClose` from the interface and the call site:
```tsx
// Option A: add close button
export function EventPopover({ event, getColor, onClose }: EventPopoverProps): React.JSX.Element {
  return (
    <div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close event details"
        className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
      >
        ✕
      </button>
      {/* ... rest of content ... */}
    </div>
  )
}

// Option B: remove the dead prop
export interface EventPopoverProps {
  event: EventPopoverEvent
  getColor: (typeId: number) => string
  // onClose removed
}
```

---

### WR-02: `WallpaperView` silently renders stale/empty data when `typesQuery` is loading or errors

**File:** `src/client/routes/wallpaper.tsx:89`
**Issue:** `WallpaperView` guards on `deadlinesQuery.isLoading` (line 89) but has no corresponding guard for `typesQuery.isLoading` or `typesQuery.isError`. When deadline types have not yet loaded, `typesById` is an empty Map, causing every `WallpaperPill` to show `typeName = 'Unknown'` and `getColor` to return the gray fallback `#374151` for all pills — all color coding and type names are wrong until types load. For a wallpaper view meant to be screenshotted, this is a silent data presentation error.

**Fix:** Add a combined loading/error guard:
```tsx
if (deadlinesQuery.isLoading || typesQuery.isLoading) {
  return <div className="animate-pulse bg-muted rounded h-4 w-40" />
}
if (deadlinesQuery.isError || typesQuery.isError) {
  return <div className="text-red-700 p-8">Failed to load deadlines. Refresh the page.</div>
}
```

---

### WR-03: Duplicate `deadline-types` query subscription in `CalendarView` and `WallpaperView`

**File:** `src/client/components/calendar/CalendarView.tsx:82-85` and `src/client/routes/wallpaper.tsx:35-38`
**Issue:** Both `CalendarView` and `WallpaperView` declare their own `useQuery({ queryKey: ['deadline-types'] })` call AND also call `useTypeColors()` which issues the same query internally. This creates two active subscriptions to the identical query key within the same component tree. TanStack Query deduplicates the network request, but both subscriptions independently track state, and the component holds two separate references to the data (one via `typesQuery.data` for `typesById`, one via `useTypeColors()`'s internal cache). If `useTypeColors` and the local `typesQuery` are ever on different stale/fresh boundaries, colors and type names can diverge between the event pills and the popover.

**Fix:** Remove the redundant local `typesQuery` from both components. Derive `typesById` from `useTypeColors().colors` instead:
```tsx
// In CalendarView and WallpaperView — replace local typesQuery with:
const { getColor, colors } = useTypeColors()
// Build typesById from the hook's colors map (or extend useTypeColors to return type objects)
// Better: extend useTypeColors to also expose the full type objects
```

---

### WR-04: `aria-labelledby="event-popover-title"` references an element that may not be in the DOM

**File:** `src/client/components/calendar/CalendarView.tsx:153`
**Issue:** `PopoverContent` carries `aria-labelledby="event-popover-title"`. The `h3` with `id="event-popover-title"` lives inside `EventPopover`, which is only rendered when `selectedEvent !== null` (line 154). On the initial page load — before any event has been clicked — `popoverOpen` is `false` and `selectedEvent` is `null`. Radix UI's `PopoverContent` renders inside a portal; when `popoverOpen` is `false` the portal is not in the DOM, so the broken reference is harmless in that state. However, if `popoverOpen` is `true` but `selectedEvent` is somehow null (race between state updates), the `aria-labelledby` points to a non-existent element, making the popover unlabelled for screen readers.

The two `setState` calls in `eventClick` (line 143 `setSelectedEvent(...)` and line 148 `setPopoverOpen(true)`) are synchronous in React 19's automatic batching and will always arrive together, so the race is extremely unlikely in practice. But the guard `{selectedEvent && ...}` inside `PopoverContent` means the labelled-by target can be absent.

**Fix:** Always render the `EventPopover` (or at least the `h3`) even when the popover is closed, or use a static aria-label on `PopoverContent` instead:
```tsx
<PopoverContent aria-label="Event details">
```

---

### WR-05: `CalendarView` error banner's `onDismiss` is a permanent no-op

**File:** `src/client/components/calendar/CalendarView.tsx:117`
**Issue:** When `deadlinesQuery.isError`, an `ErrorBanner` is rendered with `onDismiss={() => {}}`. Dismissing the banner has no effect — the error is still there (because `isError` is still true), so the banner immediately re-renders on the next render cycle. From the user's perspective the dismiss button appears to do nothing (because it does nothing). This is misleading UI.

**Fix:** Either trigger a refetch on dismiss, or omit the dismiss affordance when error is unrecoverable without navigation:
```tsx
<ErrorBanner
  message="Couldn't load deadlines. Refresh the page."
  onDismiss={() => deadlinesQuery.refetch()}
/>
```

---

## Info

### IN-01: `color: '#fff'` hardcoded in `EventPopover` Badge style

**File:** `src/client/components/calendar/EventPopover.tsx:35`
**Issue:** The Badge inline style uses `color: '#fff'` — a hardcoded hex value. While `#fff` is white (not a type color and not covered by the TYPE-06 prohibition on type-color hex), it is inconsistent with the pattern of using CSS custom properties (`var(--foreground)`, etc.) everywhere else in the codebase. If the app gains a dark-mode-capable badge component, this will be invisible on dark backgrounds.

**Fix:**
```tsx
<Badge style={{ backgroundColor: getColor(event.typeId), color: 'white' }}>
// Or better, define a CSS custom property for forced-light text:
<Badge style={{ backgroundColor: getColor(event.typeId) }} className="text-white">
```

---

### IN-02: `useTypeColors` `getColor` function is not stable (recreated on every render)

**File:** `src/client/hooks/useTypeColors.ts:32-42`
**Issue:** `getColor` is defined as a plain function inside `useTypeColors` — it is recreated on every render. `CalendarView` passes `getColor` as a prop to `eventContent` (a render prop for FullCalendar). FullCalendar compares `eventContent` by reference to decide whether to re-render event cells. A new `getColor` reference on every `CalendarView` render causes FullCalendar to re-render all event pills unnecessarily.

**Fix:** Wrap `getColor` in `useCallback`:
```tsx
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

### IN-03: `DeadlineForm` default parameter `= {}` on a destructured prop is redundant

**File:** `src/client/components/DeadlineForm.tsx:37`
**Issue:** `export function DeadlineForm({ selectedDate }: DeadlineFormProps = {})` uses a default parameter `= {}` on the destructured argument. In React, component functions are always called with at least `{}` as props — the default is unreachable. TypeScript also doesn't need it because `selectedDate` is already optional (`selectedDate?: string`). It adds noise and could mislead readers into thinking the component can be called without props in a non-React context.

**Fix:**
```tsx
export function DeadlineForm({ selectedDate }: DeadlineFormProps) {
```

---

_Reviewed: 2026-05-22_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
