---
phase: 04-crud-completions-type-management
fixed_at: 2026-05-23T12:24:45Z
review_path: .planning/phases/04-crud-completions-type-management/04-REVIEW.md
iteration: 1
findings_in_scope: 4
fixed: 4
skipped: 0
status: all_fixed
---

# Phase 04: Code Review Fix Report

**Fixed at:** 2026-05-23T12:24:45Z
**Source review:** .planning/phases/04-crud-completions-type-management/04-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 4 (CR-01, WR-01, WR-02, WR-03; IN-01 and IN-02 excluded per scope)
- Fixed: 4
- Skipped: 0

## Fixed Issues

### CR-01: "Other" type protection can be bypassed by rename-then-delete

**Files modified:** `src/server/routes/deadline-types.ts`, `src/server/routes/deadline-types.test.ts`
**Commit:** c3b4d40
**Applied fix:** Added a guard in the PATCH `/api/deadline-types/:id` handler that calls `getDeadlineTypeById(id)` before applying the update. If the existing type's name lowercases to `"other"` and the request body includes a `name` field, the handler returns `409 { code: 'type_protected', message: 'The "Other" type cannot be renamed.' }`. Recoloring "Other" (patch contains only `color`) remains allowed. Added three new PATCH tests: rename rejected for mixed-case "Other", rename rejected for lowercase "other", recolor allowed.

### WR-01: DeadlineRow permanently stuck in `executing` state when delete fails

**Files modified:** `src/client/components/list/DeadlineRow.tsx`, `src/client/components/list/ListView.tsx`, `src/client/components/list/BucketSection.tsx`, `src/client/App.tsx`, `src/client/components/list/DeadlineRow.delete.test.tsx`
**Commit:** d51d335
**Applied fix:** Changed the `onDelete` prop signature from `(id: number) => void` to `(id: number, onError: () => void) => void`. `DeadlineRow` now passes `() => setDeleteStep('idle')` as the second argument when firing the confirm-click handler. `App.tsx` threads the `onError` callback directly into `mutations.remove.mutate(id, { onError })` so TanStack Query calls it on any mutation failure, returning the row to idle. `BucketSection` and `ListView` prop types updated to match. Updated the existing "fires onDelete callback" test to assert the new signature (two args, second is a function); added a new WR-01 recovery test that captures the reset callback and verifies the row returns to idle after it is invoked.

### WR-02: TYPE-06 guard's `ALLOWED_HEX` set is case-inconsistent with its normalization

**Files modified:** `tests/type-color-source.test.ts`
**Commit:** 44130a4
**Applied fix:** Added `.map(h => h.toUpperCase())` to the `ALLOWED_HEX` Set constructor array literal so all entries are normalized to uppercase at declaration time. This matches the `m[0].toUpperCase()` normalization applied to each found hex literal in source, eliminating the case-mismatch trap for future entries containing lowercase alpha hex digits.

### WR-03: `TypeListItem` delete fires immediately with no confirmation

**Files modified:** `src/client/components/settings/TypeListItem.tsx`, `src/client/components/settings/TypeListItem.delete.test.tsx`
**Commit:** f9b87e6
**Applied fix:** Added `DeleteStep = 'idle' | 'confirm'` state to `TypeListItem`. First Delete click sets `deleteStep` to `'confirm'`; the original "Delete" button is replaced by an "Are you sure?" button. Second click calls `setDeleteStep('idle')` then `handleDelete()` which fires `mutations.remove.mutate`. A 5-second `useEffect` timeout resets from `'confirm'` to `'idle'`; Escape key and onBlur also reset. The existing 409 error banner for in-use/protected responses is unchanged. Created `TypeListItem.delete.test.tsx` with 7 tests covering: initial opacity, first-click confirm appearance, second-click mutation fire, first-click-does-not-fire-mutation, Escape reset, 5-second timeout reset, and blur reset.

---

_Fixed: 2026-05-23T12:24:45Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
