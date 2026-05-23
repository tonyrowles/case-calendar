---
phase: 04-crud-completions-type-management
reviewed: 2026-05-23T00:00:00Z
depth: standard
files_reviewed: 24
files_reviewed_list:
  - src/client/App.tsx
  - src/client/main.tsx
  - src/client/routes/settings.tsx
  - src/client/routes/wallpaper.tsx
  - src/client/components/DeadlineForm.tsx
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/calendar/EventPill.tsx
  - src/client/components/calendar/calendar.css
  - src/client/components/filters/FilterBar.tsx
  - src/client/components/list/DeadlineRow.tsx
  - src/client/components/list/ListView.tsx
  - src/client/components/settings/TypeListItem.tsx
  - src/client/components/settings/AddTypeRow.tsx
  - src/client/components/settings/ColorSwatchPicker.tsx
  - src/client/hooks/useDeadlineMutations.ts
  - src/client/hooks/useDeadlineTypeMutations.ts
  - src/client/hooks/useFilters.ts
  - src/client/lib/api.ts
  - src/server/queries.ts
  - src/server/routes/deadlines.ts
  - src/server/routes/deadline-types.ts
  - src/shared/lib/filters.ts
  - src/shared/schemas/deadline.ts
  - src/shared/schemas/deadlineType.ts
  - tests/type-color-source.test.ts
findings:
  critical: 1
  warning: 3
  info: 2
  total: 6
status: issues_found
---

# Phase 04: Code Review Report

**Reviewed:** 2026-05-23
**Depth:** standard
**Files Reviewed:** 24
**Status:** issues_found

## Summary

Phase 4 adds PATCH/DELETE deadline endpoints, POST/PATCH/DELETE deadline-type endpoints, dual-mode DeadlineForm, 2-step inline delete confirm, per-row complete checkbox, FilterBar show-completed toggle, and the /settings page. The overall architecture is sound: schemas use `.strict()` and `.refine(>0 keys)`, the "Other" delete guard is correctly case-insensitive, query key invalidation is complete, and SAFE-01/02/03 compliance is maintained throughout.

Three issues require attention before shipping. The most serious is a logic gap in the server: the PATCH route for deadline-types does not guard against renaming the "Other" type away, which allows a two-step bypass of the delete-protection invariant. Below that, DeadlineRow gets permanently stuck in the `executing` state if a DELETE request fails at the network/server layer. Two warnings round out the mandatory fixes.

---

## Critical Issues

### CR-01: "Other" type protection can be bypassed by rename-then-delete

**File:** `src/server/routes/deadline-types.ts:61-94`
**Issue:** The DELETE handler (line 110) guards against deletion when `type.name.toLowerCase() === 'other'`, but the PATCH handler (lines 61-94) contains no corresponding guard. A client can rename the "Other" type (e.g., `PATCH { name: "Misc" }`) and then immediately delete it, bypassing the invariant entirely. The server will accept both requests without complaint.

Attack sequence:
1. `PATCH /api/deadline-types/1 { "name": "Misc" }` — succeeds (no guard)
2. `DELETE /api/deadline-types/1` — succeeds (name is now "Misc", not "Other")

This is not a hypothetical: the TypeListItem UI allows renaming any type, including "Other", and the inline rename input has no client-side guard either.

**Fix:** Add an "Other" protection check to both the PATCH route and (optionally) the TypeListItem UI:

```typescript
// In PATCH /deadline-types/:id handler, after fetching the type:
const existing = getDeadlineTypeById(id)
if (!existing) {
  return c.json({ error: { code: 'not_found', message: 'Type not found' } }, 404)
}
if (existing.name.toLowerCase() === 'other' && patch.name !== undefined) {
  return c.json(
    { error: { code: 'type_protected', message: 'The "Other" type cannot be renamed.' } },
    409
  )
}
```

Alternatively, store protection as a boolean `isProtected` column in the DB so both guards draw from a single source of truth.

---

## Warnings

### WR-01: DeadlineRow permanently stuck in `executing` state when delete fails

**File:** `src/client/components/list/DeadlineRow.tsx:180-181` and `src/client/hooks/useDeadlineMutations.ts:29-34`

**Issue:** When the user confirms a delete, `setDeleteStep('executing')` is called and `onDelete?.(id)` is fired. `App.onDelete` calls `mutations.remove.mutate(id)`. `useDeadlineMutations.remove` has only an `onSuccess: invalidate` callback — there is no `onError` handler. If the DELETE request fails (network error, 500, or 404), the mutation silently fails, the query is not invalidated, and the row remains rendered with `deleteStep === 'executing'`. That state renders a disabled, non-clickable "Confirm Delete" button with no error message and no way to reset. The row is permanently frozen until the page is refreshed.

**Fix:** Thread an error callback from `App.onDelete` back to `DeadlineRow`, or pass a reset function:

```tsx
// Option A: App passes an onDeleteError callback to ListView/DeadlineRow
onDelete={(id, onError) => {
  mutations.remove.mutate(id, {
    onError: () => onError?.()
  })
}}

// In DeadlineRow onClick confirm:
onDelete?.(deadline.id, () => setDeleteStep('idle'))
```

A simpler alternative is to add a global `onError` to `useDeadlineMutations.remove` that resets via a passed setter, though that leaks UI concerns into the hook.

### WR-02: TYPE-06 guard's `ALLOWED_HEX` set is case-inconsistent with its normalization

**File:** `tests/type-color-source.test.ts:10-14` and `tests/type-color-source.test.ts:32`

**Issue:** The test normalizes each found hex to uppercase (`m[0].toUpperCase()`) before calling `ALLOWED_HEX.has(...)`, but the `ALLOWED_HEX` set entries are stored in their original mixed case (`'#374151'`, `'#B91C1C'`). This works today because `'#374151'` has no alpha hex digits (so upper/lower are identical) and `'#B91C1C'` is already uppercase. However, if a future developer adds an entry like `'#1d4ed8'` to `ALLOWED_HEX`, the guard will silently fail: `'#1D4ED8'` (found in source, uppercased) will not match `'#1d4ed8'` in the set, and every source file containing that hex will be flagged as an offender — or the converse: if the source uses `'#1d4ed8'` and the set stores `'#1D4ED8'`, the guard fails the wrong way and lets the hex through. The asymmetry is a trap.

**Fix:** Normalize all `ALLOWED_HEX` entries to uppercase at declaration time:

```typescript
const ALLOWED_HEX = new Set([
  '#374151', // gray-700 — FALLBACK_COLOR in useTypeColors.ts
  '#B91C1C', // red-700  — OVERDUE_BORDER_COLOR in EventPill.tsx
].map(h => h.toUpperCase()))
```

### WR-03: `TypeListItem` delete fires immediately with no confirmation

**File:** `src/client/components/settings/TypeListItem.tsx:147-156`

**Issue:** The Delete button in `TypeListItem` calls `handleDelete` on the first click with no 2-step confirm pattern. `handleDelete` immediately fires `mutations.remove.mutate(id)`. The Delete is only blocked at the server if the type is "Other" or in-use; for any unused non-Other type, a single accidental click permanently deletes it. `DeadlineRow` (the other delete surface in this phase) correctly implements a 2-step confirm with a timeout — `TypeListItem` does not.

**Fix:** Mirror the `DeadlineRow` pattern: on the first click set a `deleteStep` to `'confirm'`, show a "Are you sure?" button, and only fire `mutations.remove.mutate` on the second click. A 5–8 second timeout returns the button to idle.

---

## Info

### IN-01: `deleteStep` phase-context comment says "5-second timeout" but implementation uses 8 seconds

**File:** `src/client/components/list/DeadlineRow.tsx:48-53`

**Issue:** The phase context document specifies a "5-second timeout" for the 2-step delete confirm. The implementation uses 8000ms. The comment in the code says "8-second timeout". The mismatch is harmless at runtime but means the spec and implementation diverge, and any tests written against the documented value would fail.

**Fix:** Align the implementation with the spec (change `8000` to `5000`) or update the spec. Either is valid; the spec should win if in doubt.

### IN-02: `ALLOWED_HEX` in TYPE-06 test is exported but the `fs` and `globSync` exports are also exposed, creating implicit test-internal coupling

**File:** `tests/type-color-source.test.ts:44`

**Issue:** `export { ALLOWED_HEX, ALLOW_TAG, globSync, fs }` at the bottom of the test file exports Node.js internals (`fs`, `globSync`) from a test module. Any future plan that `import`s from this file will pull in a transitive `fs` reference and a `globSync` instance tied to the current working directory. This makes refactoring riskier — the export contract is broader than necessary.

**Fix:** Export only the constants (`ALLOWED_HEX`, `ALLOW_TAG`) that future plans legitimately need to reference; remove `globSync` and `fs` from the export.

---

_Reviewed: 2026-05-23_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
