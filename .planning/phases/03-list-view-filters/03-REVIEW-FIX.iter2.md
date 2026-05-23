---
phase: 03-list-view-filters
fixed_at: 2026-05-23T10:31:30Z
review_path: .planning/phases/03-list-view-filters/03-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 03: Code Review Fix Report

**Fixed at:** 2026-05-23T10:31:30Z
**Source review:** .planning/phases/03-list-view-filters/03-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (1 Critical + 4 Warning)
- Fixed: 5
- Skipped: 0

## Fixed Issues

### CR-01: ESM hoisting defeats process.env.TZ assignment

**Files modified:** `src/server/index.ts`
**Commit:** b87a4cc
**Applied fix:** Removed the `process.env.TZ = 'America/Los_Angeles'` runtime assignment from the module body and replaced it with a detailed comment explaining the ESM hoisting constraint. The comment clarifies that TZ must be set externally (via `cross-env TZ=America/Los_Angeles` in npm scripts, or via shell env) before Node.js starts, because static import declarations are hoisted and evaluated before any module body code runs — meaning the in-code assignment was executing AFTER `db.ts` side effects. The npm scripts already use `cross-env` correctly; the in-code assignment was creating false confidence for direct invocations.

---

### WR-01: Orphaned `role="menuitemcheckbox"` — no `role="menu"` ancestor

**Files modified:** `src/client/components/filters/TypeFilter.tsx`
**Commit:** 8da4e55
**Applied fix:** Changed `role="menuitemcheckbox"` to `role="checkbox"` on each type label element in the TypeFilter popover. The `checkbox` role is valid standalone (unlike `menuitemcheckbox` which requires a `menu` or `menubar` ancestor per WAI-ARIA 1.2 ownership rules). The `aria-checked` attribute was kept intact.

---

### WR-02: `wallpaper.tsx` — `parseLocalDate(dateStr) ?? new Date()` silently renders today's date on parse failure

**Files modified:** `src/client/routes/wallpaper.tsx`
**Commit:** 0044d96
**Applied fix:** Refactored the `days.map` callback from an arrow-expression returning JSX to a block function that parses the date once, guards the null case with `console.error` + `return null`, and then uses the typed `parsedDate` for both `format()` calls. This eliminates the silent `new Date()` fallback that would have rendered today's date/weekday instead of surfacing a formatting error.

---

### WR-03: Dual "Clear" buttons with inconsistent labels

**Files modified:** `src/client/components/list/ListView.tsx`, `src/client/components/list/ListView.test.tsx`
**Commit:** 0734435
**Applied fix:** Removed the "Clear filters" `Button` from the ListView filtered-empty-state UI. The `p` copy "No deadlines match your filters." is retained. The `Button` import (now unused) was also removed. The FilterBar's "Clear" button is the single affordance for clearing filters, always visible above the list when filters are active. Updated the `L4` test in `ListView.test.tsx` to remove the stale assertion for the second Clear button.

---

### WR-04: Per-worker test SQLite files accumulate and are never cleaned up

**Files modified:** `src/server/test-global-teardown.ts` (new file), `vitest.config.ts`
**Commit:** 8a4c4d7
**Applied fix:** Created `src/server/test-global-teardown.ts` with a `teardown()` export that iterates `data/` and removes all files matching `deadlines-test-*.db`, `deadlines-test-*.db-shm`, and `deadlines-test-*.db-wal` using a regex pattern. Also removes the `data/backups-test/` directory recursively. Cleanup is best-effort (errors ignored) to handle files still held open by a worker. Registered via `globalSetup: ['src/server/test-global-teardown.ts']` in `vitest.config.ts`.

---

_Fixed: 2026-05-23T10:31:30Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
