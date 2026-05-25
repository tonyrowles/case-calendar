---
phase: 07-polish-quick-wins
reviewed: 2026-05-24T06:30:00Z
depth: standard
files_reviewed: 21
files_reviewed_list:
  - src/server/routes/deadlines.ics.ts
  - src/server/routes/deadlines.ics.test.ts
  - src/server/routes/deadlines.ts
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/calendar/EventPopover.tsx
  - src/client/components/calendar/EventPopover.test.tsx
  - src/client/components/calendar/DensityBadge.tsx
  - src/client/components/calendar/CalendarView.density.test.tsx
  - src/client/components/calendar/calendar.css
  - src/client/components/JumpToDateDialog.tsx
  - src/client/components/JumpToDateDialog.test.tsx
  - src/client/components/DeadlineForm.tsx
  - src/client/components/DeadlineForm.prefill.test.tsx
  - src/client/components/list/DeadlineRow.tsx
  - src/client/components/list/DeadlineRow.test.tsx
  - src/client/components/list/ListView.tsx
  - src/client/components/list/BucketSection.tsx
  - src/client/components/settings/SubscribeIcalItem.tsx
  - src/client/components/settings/SubscribeIcalItem.test.tsx
  - src/client/components/help/ShortcutsDialog.tsx
  - src/client/hooks/useKeyboardShortcuts.ts
  - src/client/routes/settings.tsx
  - src/client/App.tsx
findings:
  critical: 2
  warning: 3
  info: 2
  total: 7
status: issues_found
---

# Phase 7: Code Review Report

**Reviewed:** 2026-05-24T06:30:00Z
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

## Summary

Phase 7 ships four orthogonal features (iCal feed, jump-to-date shortcut, density badge, quick-duplicate) on a stable codebase. The implementation is generally well-structured and follows established patterns. All four focus-area invariants checked by the reviewer (SAFE-03, ETag scope, `!isEdit` guard, DensityBadge type) are correctly implemented.

Two blockers were found: a test (Test 10) that passes for the wrong reason and does not actually exercise the 50-item cap it claims to verify; and an unstable object reference passed as the `prefillValues` prop that causes the `useEffect` to re-fire on every App render, stealing focus from whatever the user is typing. Two additional warnings and two info items round out the report.

---

## Critical Issues

### CR-01: Test 10 is a false pass — the 50-typeId cap is never exercised

**File:** `src/server/routes/deadlines.ics.test.ts:141-155`

**Issue:** Test 10 seeds 51 deadlines with dates `2026-06-01` through `2026-06-51`. SQLite accepts text dates without validation, so `2026-06-31` through `2026-06-51` are stored successfully. When the ICS handler processes these rows it calls `createEvents()` with `start: [2026, 6, 51]` for the last 21 events. The `ics` package (verified by live execution) validates day values and enforces `day <= 31`, so it returns `{ error: <ValidationError>, value: undefined }` for any batch containing an out-of-range day. The handler hits the `if (error || !value)` branch and returns HTTP 500 with a JSON error body.

The test then counts `BEGIN:VEVENT` occurrences in the response body. The 500 body is `{"error":{"code":"ics_error","message":"..."}}` — zero VEVENT matches — so `count = 0`, and `0 <= 50` is trivially true. The test passes, but it tested the error path, not the 50-cap behavior.

The actual 50-item cap (the `.slice(0, 50)` on typeIds) is never exercised by any test in the suite.

**Fix:** Use valid dates capped to 28 (safe for all months) and verify the response is 200 with exactly 50 events, not just `<= 50`:

```typescript
it('Test 10 (?type cap): at most 50 typeIds used from a long CSV', async () => {
  // Seed 51 types and 51 deadlines with VALID dates
  for (let i = 2; i <= 51; i++) {
    seedType(i, `Type${i}`, '#000000')
  }
  for (let i = 1; i <= 51; i++) {
    // Use a fixed valid date for all — only typeId differs
    seedDeadline('2026-06-15', `Case ${i}`, i)
  }
  const csvIds = Array.from({ length: 51 }, (_, k) => k + 1).join(',')
  const res = await app.request(`/api/deadlines.ics?type=${csvIds}`)
  expect(res.status).toBe(200) // must be 200, not 500
  const body = await res.text()
  const count = (body.match(/BEGIN:VEVENT/g) ?? []).length
  expect(count).toBe(50) // exactly 50, not just <= 50
})
```

---

### CR-02: `prefillValues` inline object causes `useEffect` to fire on every App render, stealing focus

**File:** `src/client/App.tsx:251-256` and `src/client/components/DeadlineForm.tsx:154-165`

**Issue:** `App.tsx` constructs the `prefillValues` prop inline inside the JSX render body:

```tsx
prefillValues={duplicateSource ? {
  date: duplicateSource.date,
  caseLabel: duplicateSource.caseLabel,
  typeId: duplicateSource.typeId,
  description: duplicateSource.description ?? '',
} : undefined}
```

Every time `App` re-renders while `duplicateSource !== null`, this expression evaluates to a **new object reference** even though the field values are identical. The `DeadlineForm` effect at line 154 depends on `[prefillValues]`:

```typescript
useEffect(() => {
  if (!prefillValues || isEdit) return
  // ...
  setFocus('caseLabel')  // focus stolen here
}, [prefillValues])
```

React's dependency comparison is reference-based (`Object.is`). Since each render produces a new object, the effect fires on every App render. The `setFocus('caseLabel')` call at the end of the effect steals keyboard focus back to the case-label input on every render.

App re-renders on: TanStack Query cache updates (including window-focus refetches with default `staleTime: 0`), filter changes, keyboard shortcut state changes, and any other state update. A user who clicks on the date picker or type selector after triggering a duplicate will have focus stolen back to the case-label input on the next refetch.

**Fix:** Derive the prefill object from `duplicateSource` inside a `useMemo` in `App.tsx`, so the reference is stable as long as `duplicateSource` hasn't changed:

```typescript
// In App.tsx — memoize so the object reference only changes when duplicateSource changes
const prefillValues = useMemo(
  () => duplicateSource ? {
    date: duplicateSource.date,
    caseLabel: duplicateSource.caseLabel,
    typeId: duplicateSource.typeId,
    description: duplicateSource.description ?? '',
  } : undefined,
  [duplicateSource]
)
```

Then pass `prefillValues={prefillValues}` to `DeadlineForm`.

---

## Warnings

### WR-01: `SubscribeIcalItem` failure-fallback URL renders inside the flex row, not below it

**File:** `src/client/components/settings/SubscribeIcalItem.tsx:75-77`

**Issue:** The outer container is `<div className="flex items-center gap-3 ...">`. When clipboard copy fails, the fallback paragraph is rendered as a direct child of this flex container:

```tsx
{copyStatus === 'failed' && (
  <p className="text-xs text-muted-foreground mt-1 break-all">{WEBCAL_URL}</p>
)}
```

In a `flex items-center` row, this `<p>` becomes another inline flex item — it appears to the right of the aria-live span rather than below the description text. The `mt-1` margin has no visual effect in a flex row. On narrow settings panels the URL text will be squeezed or overflow rather than wrapping in a readable block.

**Fix:** Wrap the main row content and the failure URL in a column layout, or use an absolute/relative positioning to place the URL below:

```tsx
<div className="flex flex-col gap-1 py-3 border-b border-border last:border-0">
  <div className="flex items-center gap-3">
    <Calendar className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
    <div className="flex-1 min-w-0" id="subscribe-ical-desc">
      {/* ... */}
    </div>
    <Button ... />
    <span aria-live="polite" className="sr-only">{/* ... */}</span>
  </div>
  {copyStatus === 'failed' && (
    <p className="text-xs text-muted-foreground break-all pl-7">{WEBCAL_URL}</p>
  )}
</div>
```

---

### WR-02: `onNewDeadline` handler does not clear `duplicateSource`, leaving stale prefill in the form

**File:** `src/client/App.tsx:121-124`

**Issue:** When the user presses `n` (New Deadline shortcut) while a duplicate prefill is active, `onNewDeadline` clears `selectedDeadlineId` and `selectedDeadlineIndex` but does not clear `duplicateSource`:

```typescript
const onNewDeadline = useCallback(() => {
  setSelectedDeadlineId(null)
  setSelectedDeadlineIndex(null)
  // setDuplicateSource(null) is missing
}, [])
```

After pressing `n`, the form heading reads "Add Deadline" (correct — no deadline selected), but the fields remain prefilled from the duplicate source. The user intended to start a fresh form, not a prefilled one. `duplicateSource` is only cleared in `onCancel` and `onSuccess` callbacks.

This is a non-destructive bug (the user can manually clear fields), but it violates the principle of least surprise for the `n` shortcut's intended behavior ("open blank new-deadline form").

**Fix:**

```typescript
const onNewDeadline = useCallback(() => {
  setSelectedDeadlineId(null)
  setSelectedDeadlineIndex(null)
  setDuplicateSource(null)   // clear prefill so 'n' always gives a blank form
}, [])
```

---

## Info

### IN-01: JumpToDateDialog closes twice on date selection — redundant `setJumpDialogOpen(false)` call

**File:** `src/client/components/JumpToDateDialog.tsx:40-41` and `src/client/App.tsx:299-302`

**Issue:** When a date is selected, the dialog close is triggered from two places:

1. `JumpToDateDialog.tsx` line 41: `onOpenChange(false)` — which calls `setJumpDialogOpen(false)` in App.
2. `App.tsx` line 300: The `onDateSelect` handler itself calls `setJumpDialogOpen(false)` before `jumpToDate`.

React will batch both `setState(false)` calls into one render (no extra render cost), but the redundancy means if the `JumpToDateDialog` is ever refactored to not call `onOpenChange` itself (e.g., to allow the parent to animate out), App's explicit close in `onDateSelect` provides the correct behavior. The current code is redundant but harmless.

**Fix (optional):** Either remove the explicit `setJumpDialogOpen(false)` from App's `onDateSelect` (trusting the dialog to close itself), or remove the `onOpenChange(false)` call from inside `JumpToDateDialog`'s `onSelect` and close solely from the parent. Pick one source of truth.

---

### IN-02: `conditions` type annotation in ICS handler is narrower than it needs to be

**File:** `src/server/routes/deadlines.ics.ts:48`

**Issue:**

```typescript
const conditions: ReturnType<typeof eq>[] = []
```

The conditions array holds results from `eq()`, `inArray()`, and `isNull()`. All three operators return types that extend Drizzle's `SQLWrapper`, but `ReturnType<typeof eq>` is the specific return type of `eq` only. TypeScript accepts the pushes because the actual return types are structurally compatible (verified: server TypeScript compiles clean), but the annotation is misleading — it documents the wrong type.

**Fix:** Use Drizzle's shared SQL type or `Parameters<typeof and>[0][]`:

```typescript
import type { SQL } from 'drizzle-orm'
// ...
const conditions: SQL[] = []
```

Or simply omit the annotation and let TypeScript infer:

```typescript
const conditions = [] as ReturnType<typeof and>[]
```

---

_Reviewed: 2026-05-24T06:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
