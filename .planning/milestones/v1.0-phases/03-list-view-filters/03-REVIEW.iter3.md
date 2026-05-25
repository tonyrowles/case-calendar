---
phase: 03-list-view-filters
reviewed: 2026-05-23T18:00:00Z
depth: standard
iteration: 2
files_reviewed: 20
files_reviewed_list:
  - src/client/App.tsx
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/filters/CaseCombobox.tsx
  - src/client/components/filters/DateRangeSelect.tsx
  - src/client/components/filters/FilterBar.tsx
  - src/client/components/filters/TypeFilter.tsx
  - src/client/components/list/BucketSection.tsx
  - src/client/components/list/DeadlineRow.tsx
  - src/client/components/list/ListView.tsx
  - src/client/hooks/useDocumentTitle.ts
  - src/client/hooks/useFilters.ts
  - src/client/lib/api.ts
  - src/client/routes/wallpaper.tsx
  - src/server/db.ts
  - src/server/index.ts
  - src/server/queries.ts
  - src/server/routes/case-labels.ts
  - src/server/test-global-teardown.ts
  - src/shared/lib/buckets.ts
  - src/shared/lib/filters.ts
findings:
  critical: 0
  warning: 2
  info: 0
  total: 2
status: issues_found
---

# Phase 03: Code Review Report (Iteration 2)

**Reviewed:** 2026-05-23
**Depth:** standard
**Iteration:** 2 (post-fix re-review)
**Files Reviewed:** 20
**Status:** issues_found

## Summary

Iteration 1 fixed CR-01 (ESM hoisting / TZ), WR-01 (ARIA role on TypeFilter), WR-02 (wallpaper parseLocalDate fallback), WR-03 (duplicate Clear button), and WR-04 (test DB accumulation). All five fixes are present and correctly applied. No regressions against SAFE-01/02/03, TYPE-06, XSS, or external network invariants were introduced.

Two new warnings remain. The WR-01 fix solved the menu-ownership ARIA violation but introduced a structural ARIA issue on the same element: `role="checkbox"` is now applied to a `<label>` that wraps a Radix `<button role="checkbox">`, producing nested interactive content and a duplicate checkbox announcement for assistive technology. Separately, the WR-03 fix removed the Clear button usage from `ListView` but left the `clearFilters` prop declared in the interface and destructured in the component signature — a dead parameter that will cause TypeScript to emit an error if `noUnusedLocals` is ever enabled, and constitutes misleading API surface today.

The three Info items from iteration 1 (IN-01 through IN-03) are unchanged — none required code fixes and none were regressed.

---

## Warnings

### WR-01: `role="checkbox"` on `<label>` wrapping Radix `<button role="checkbox">` — nested interactive elements and duplicate AT announcement

**File:** `src/client/components/filters/TypeFilter.tsx:42-58`

**Issue:** The iteration-1 WR-01 fix correctly removed `role="menuitemcheckbox"` (which required a `role="menu"` ancestor it lacked) and replaced it with `role="checkbox"`. However, `role="checkbox"` was applied to the `<label>` element that *wraps* the Radix `Checkbox` component. Radix `CheckboxPrimitive.Root` renders a `<button role="checkbox" aria-checked={...}>` in the DOM. The result is:

```html
<label role="checkbox" aria-checked="false">   <!-- outer: label overridden to role=checkbox -->
  <button role="checkbox" aria-checked="false"> <!-- inner: Radix renders this -->
    ...
  </button>
</label>
```

This creates two problems:

1. **Nested interactive content:** WAI-ARIA forbids placing interactive content (a `<button>`) inside another interactive role (`role="checkbox"` on the label). Screen readers that follow the spec skip or mis-announce the inner element.
2. **Duplicate checkbox announcement:** The outer `<label role="checkbox">` and the inner `<button role="checkbox">` both announce as checkboxes for each type entry. A screen reader user navigating by role will encounter two checkboxes per type, doubling the announced count.
3. **Non-focusable outer role:** The outer `<label role="checkbox">` has no `tabIndex`, so keyboard users cannot focus it directly; only the inner Radix button is reachable. A `role="checkbox"` element that is not keyboard-reachable violates ARIA authoring practices.

**Fix:** Remove `role="checkbox"` and `aria-checked` from the `<label>` entirely. The Radix `Checkbox` already carries the correct role, `aria-checked`, and keyboard behavior. The `<label>` wrapper provides the click target and visual layout — let it remain a plain label without an overriding ARIA role. Optionally add `htmlFor` association via a generated id, or rely on the wrapping-label click propagation (which Radix supports):

```tsx
{types.map(t => (
  <label
    key={t.id}
    // Remove: role="checkbox" aria-checked={...}
    className="flex items-center gap-2 px-2 py-2 rounded-sm hover:bg-muted/50 cursor-pointer"
  >
    <Checkbox
      checked={filters.typeIds.includes(t.id)}
      onCheckedChange={(checked) => toggle(t.id, !!checked)}
      // Radix Checkbox renders <button role="checkbox" aria-checked={...}> — this is sufficient
    />
    <span
      className="w-3 h-3 rounded-full shrink-0"
      style={{ backgroundColor: getColor(t.id) }}
      aria-hidden="true"
    />
    <span className="text-sm text-foreground flex-1">{t.name}</span>
  </label>
))}
```

---

### WR-02: `clearFilters` prop declared and destructured in `ListView` but never used — dead API surface introduced by WR-03 fix

**File:** `src/client/components/list/ListView.tsx:23,32`

**Issue:** The WR-03 fix (commit `0734435`) removed the inline "Clear filters" button from the `ListView` empty state, which was the only call site for the `clearFilters` prop. The prop was not removed from the interface or the component signature:

- Line 23: `clearFilters: () => void` remains in `ListViewProps`
- Line 32: `clearFilters,` remains in the destructure

The prop is never referenced in the function body. This creates false API surface: callers (including `App.tsx`) must continue passing `clearFilters={clearAll}` to satisfy TypeScript even though the value is discarded. If `noUnusedLocals` or `noUnusedParameters` is ever added to `tsconfig.json`, this will become a compile error. It also misleads future maintainers into assuming the ListView acts on the callback.

**Fix:** Remove the dead prop from the interface and destructuring:

```tsx
// Remove from ListViewProps:
export interface ListViewProps {
  deadlines: Deadline[] | undefined
  isLoading: boolean
  isError: boolean
  // clearFilters: () => void  <-- delete this line
  filtersActive: boolean
  todayStr: string
}

// Remove from component signature:
export function ListView({
  deadlines,
  isLoading,
  isError,
  // clearFilters,  <-- delete this line
  filtersActive,
  todayStr,
}: ListViewProps): React.JSX.Element {
```

Also remove the corresponding prop from `App.tsx` line 91:

```tsx
<ListView
  deadlines={filteredDeadlines}
  isLoading={deadlinesQuery.isLoading}
  isError={deadlinesQuery.isError}
  // clearFilters={clearAll}  <-- delete this line
  filtersActive={!isDefault}
  todayStr={todayStr}
/>
```

---

_Reviewed: 2026-05-23_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
_Iteration: 2_
