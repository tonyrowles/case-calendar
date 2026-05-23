---
phase: 03-list-view-filters
reviewed: 2026-05-23T00:00:00Z
depth: standard
files_reviewed: 31
files_reviewed_list:
  - src/client/App.tsx
  - src/client/App.filters.test.tsx
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/filters/CaseCombobox.tsx
  - src/client/components/filters/CaseCombobox.test.tsx
  - src/client/components/filters/DateRangeSelect.tsx
  - src/client/components/filters/DateRangeSelect.test.tsx
  - src/client/components/filters/FilterBar.tsx
  - src/client/components/filters/FilterBar.test.tsx
  - src/client/components/filters/TypeFilter.tsx
  - src/client/components/filters/TypeFilter.test.tsx
  - src/client/components/list/BucketSection.tsx
  - src/client/components/list/BucketSection.test.tsx
  - src/client/components/list/DeadlineRow.tsx
  - src/client/components/list/DeadlineRow.test.tsx
  - src/client/components/list/ListView.tsx
  - src/client/components/list/ListView.test.tsx
  - src/client/hooks/useDocumentTitle.ts
  - src/client/hooks/useDocumentTitle.test.ts
  - src/client/hooks/useFilters.ts
  - src/client/hooks/useFilters.test.ts
  - src/client/lib/api.ts
  - src/client/routes/wallpaper.tsx
  - src/server/index.ts
  - src/server/queries.ts
  - src/server/routes/case-labels.ts
  - src/server/routes/case-labels.test.ts
  - src/server/db.ts
  - src/shared/lib/buckets.ts
  - src/shared/lib/filters.ts
  - src/shared/lib/buckets.test.ts
  - src/shared/lib/filters.test.ts
findings:
  critical: 1
  warning: 4
  info: 3
  total: 8
status: issues_found
---

# Phase 03: Code Review Report

**Reviewed:** 2026-05-23
**Depth:** standard
**Files Reviewed:** 31
**Status:** issues_found

## Summary

Phase 3 delivers bucketed ListView, FilterBar (case combobox, type multi-select, date range preset), URL-driven filter state via `useFilters`, `classifyDeadline`/`groupByBucket`/`applyFilters` pure utilities, `GET /api/case-labels`, and `useDocumentTitle`. The core logic is sound: SAFE-01/02 date round-trip invariants are respected throughout, TYPE-06 is upheld in the new components, the CONTEXT-locked `(date, createdAt)` sort tie-break is correctly implemented, and URL injection vectors are properly clamped. The filter pipeline is well-designed with clean AND semantics and injected `todayStr`.

One blocker is present: a fundamental ESM hoisting issue causes `process.env.TZ` to be set **after** `db.ts` side effects already ran in direct Node.js invocations. Four warnings cover an orphaned ARIA role, a silent fallback with wrong semantics in `wallpaper.tsx`, dual "Clear" button UX inconsistency, and accumulating per-worker test DB files. Three info items address minor code quality concerns.

## Critical Issues

### CR-01: `process.env.TZ` assignment is hoisted past by ESM static imports — TZ not set before `db.ts` runs on direct invocations

**File:** `src/server/index.ts:4`

**Issue:** The comment on line 1 says "TZ must be set before any date-dependent code loads." The assignment `process.env.TZ = 'America/Los_Angeles'` appears at line 4 in the module body. However, in ESM (`"type": "module"` or `.mjs`), **all static `import` declarations are hoisted and evaluated before any module body code runs.** This means `import './db.js'` (line 9) — which triggers `new Database(DB_PATH)`, `verifyPragmas`, `runStartupBackup`, and `runStartupTriggers` as side effects — executes **before** the `process.env.TZ` assignment on line 4.

`src/server/db-init.ts:51` calls `toISODateString(new Date())` during `runStartupBackup` to build the backup filename. If the process TZ is not `America/Los_Angeles` at that point, the backup timestamp uses the system timezone instead of the intended one. In a CI environment or Docker container where the system TZ is UTC, this produces a backup file named with the wrong local date (e.g., 23:XX UTC on 2026-05-22 is still 2026-05-22 local, but the failure window is real at midnight).

The `cross-env TZ=...` in npm scripts is the actual guard, but the comment in index.ts misleads future maintainers into believing the runtime assignment also works for direct invocations — it does not.

**Fix:** Move the TZ assignment to a dedicated file that is imported **first**, before any other imports:

```typescript
// src/server/set-tz.ts  (new file — import this FIRST in index.ts)
// Must be a separate module loaded before db.ts to beat ESM hoisting.
process.env.TZ = 'America/Los_Angeles'
```

Then in `src/server/index.ts`, reorder to a dynamic import so TZ is guaranteed to be set before db.ts loads:

```typescript
// Option A: dynamic import guard at the top of index.ts
// (only needed for direct `node src/server/index.ts` invocations)
if (!process.env.TZ) {
  process.env.TZ = 'America/Los_Angeles'
  // Re-exec the process so the TZ setting takes effect before any module loads.
  // For production use cross-env TZ=America/Los_Angeles in the npm start script.
}
```

Or, more simply, update the npm start/dev scripts (and document in README) that `cross-env TZ=America/Los_Angeles` is **required** and remove the misleading in-code comment claiming runtime assignment works. The current code creates a false sense of safety.

---

## Warnings

### WR-01: Orphaned `role="menuitemcheckbox"` — no `role="menu"` ancestor violates WAI-ARIA ownership rules

**File:** `src/client/components/filters/TypeFilter.tsx:44`

**Issue:** Each type label element has `role="menuitemcheckbox"`. WAI-ARIA 1.2 requires that `menuitemcheckbox` be owned (directly or transitively) by a `role="menu"` or `role="menubar"` container. The `<PopoverContent>` element (line 39) has no role attribute, and the wrapping `<div>` (line 40) has no role. This means the `menuitemcheckbox` elements are not inside any menu context, making the ARIA pattern invalid. Screen readers that perform ownership validation (NVDA, JAWS in strict mode) may announce these as in an unknown context or ignore the role entirely, degrading keyboard-nav accessibility.

**Fix:** Add `role="menu"` to the wrapping div, or switch to `role="option"` with `role="listbox"` on the container, which is semantically more appropriate for a filter multi-select:

```tsx
// Option A: listbox pattern (preferred for filter checkboxes)
<PopoverContent className="w-[220px] p-2" aria-label="Deadline type filter">
  <div role="listbox" aria-multiselectable="true" className="flex flex-col gap-1">
    {types.map(t => (
      <label
        key={t.id}
        role="option"
        aria-selected={filters.typeIds.includes(t.id)}
        ...
```

```tsx
// Option B: menu pattern (matches current intent)
<PopoverContent className="w-[220px] p-2" aria-label="Deadline type filter">
  <div role="menu" className="flex flex-col gap-1">
    {types.map(t => (
      <label
        key={t.id}
        role="menuitemcheckbox"
        aria-checked={filters.typeIds.includes(t.id)}
        ...
```

---

### WR-02: `wallpaper.tsx` — `parseLocalDate(dateStr) ?? new Date()` silently renders today's date/day on parse failure

**File:** `src/client/routes/wallpaper.tsx:139,142`

**Issue:** Lines 139 and 142 use `parseLocalDate(dateStr) ?? new Date()` as the argument to `format()`. The `dateStr` values come from `toISODateString(d)` where `d` is a valid `Date`, so `parseLocalDate` should never return `null` in practice. However, the fallback `new Date()` (no-arg, returns the current moment) is semantically wrong as a fallback for a specific calendar date: it would render today's month/day/weekday instead of surfacing an error. If the upstream `toISODateString` ever produces a malformed string (e.g., due to a future refactor), the bug would be invisible — the wallpaper column header would silently show the wrong date.

**Fix:** Replace the silent fallback with an explicit guard:

```tsx
// In the day column header block:
const parsedDate = parseLocalDate(dateStr)
if (!parsedDate) {
  // This should never happen; dateStr always comes from toISODateString(validDate)
  console.error(`wallpaper: unparseable dateStr: ${dateStr}`)
  return null
}
// ...
<div className="text-4xl font-semibold">
  {format(parsedDate, 'MMM d').toUpperCase()}
</div>
<div style={{ fontSize: '28px' }} className="text-muted-foreground">
  {format(parsedDate, 'EEEE')}
</div>
```

---

### WR-03: Dual "Clear" buttons with inconsistent labels when filters are active and list returns empty results

**File:** `src/client/components/filters/FilterBar.tsx:20` / `src/client/components/list/ListView.tsx:101-102`

**Issue:** When filters are active and produce zero matching results, both the `FilterBar` "Clear" button (`aria-label="Clear all filters"`, visible text "Clear") and the `ListView` inline "Clear filters" button are simultaneously rendered and both call `clearAll`. A user sees two separate affordances to clear filters, with different labels — one says "Clear" (FilterBar), one says "Clear filters" (ListView empty state). This creates confusion about whether they do the same thing. Additionally, `FilterBar`'s button text is "Clear" but its `aria-label` is "Clear all filters" — these diverge, so sighted users and screen reader users get different labels.

**Fix:** Either suppress the `ListView` "Clear filters" button when `FilterBar` is visible (since the user can already see it), or make both labels identical. At minimum, align the `FilterBar` button text content with its `aria-label`:

```tsx
// FilterBar.tsx — make visible text match aria-label
<Button
  variant="ghost"
  className="h-9 text-sm text-muted-foreground hover:text-foreground"
  aria-label="Clear all filters"
  onClick={clearAll}
>
  Clear all filters
</Button>
```

---

### WR-04: Per-worker test SQLite files (`deadlines-test-*.db`) accumulate and are never cleaned up

**File:** `src/server/db.ts:19-20`

**Issue:** Each Vitest worker creates `data/deadlines-test-${TEST_WORKER_ID}.db`. There is no cleanup step (no `afterAll` that calls `sqlite.close()` and `fs.unlinkSync(DB_PATH)`, and no `globalTeardown` in Vitest config). Over time, each test run leaves behind additional `deadlines-test-*.db` files. On a CI machine with many test runs, these accumulate indefinitely. More critically, the `data/backups-test/` directory created on line 24 is also never cleaned. In CI/CD environments, this can cause disk pressure and makes it impossible to distinguish test artifacts from fresh failures.

**Fix:** Add a Vitest `globalTeardown` that removes test DB files, or add a cleanup in each test file's `afterAll`:

```typescript
// vitest.config.ts or per-test afterAll
import fs from 'node:fs'
import path from 'node:path'

// In global teardown:
const testDbPattern = /^deadlines-test-.+\.db$/
const dataDir = path.join(process.cwd(), 'data')
for (const file of fs.readdirSync(dataDir)) {
  if (testDbPattern.test(file)) {
    fs.unlinkSync(path.join(dataDir, file))
  }
}
```

Alternatively, use `:memory:` for tests by checking `IS_TEST && !VITEST_POOL_ID`:

```typescript
const DB_PATH = IS_TEST
  ? ':memory:'  // in-memory per-worker, no cleanup needed
  : path.join(process.cwd(), 'data', 'deadlines.db')
```

Note: `:memory:` works if each worker module is isolated (Vitest's `isolate: true` default). Verify `better-sqlite3` supports `:memory:` for the test use-case.

---

## Info

### IN-01: `FilterBar` always renders in both list and calendar views — filters affect `CalendarView` silently

**File:** `src/client/App.tsx:59`

**Issue:** `FilterBar` is rendered outside the view conditional, so it is always visible regardless of whether the user is in list or calendar view. The `filteredDeadlines` prop is passed to `CalendarView` (line 100), meaning calendar events are silently filtered. There is no visual indication in the calendar view that a filter is active — a user who has filtered by case and then switches to calendar may not realize only some events are shown. This is not a bug (it is consistent with the VIEW-05 spec), but the FilterBar "Clear all filters" button is the only signal, which can be missed.

**Suggestion:** In a future phase, add a banner or badge in the calendar header when filters are active (e.g., "Showing X of Y deadlines — filters active"). No code change required for Phase 3.

---

### IN-02: `BucketSection` re-opens collapsed buckets on any filter change, not only meaningful ones

**File:** `src/client/components/list/BucketSection.tsx:26-28`

**Issue:** The `useEffect` on line 26 runs `setIsOpen(true)` whenever `deadlines.length` changes. This means that if a user deliberately collapses a bucket and then a background refetch returns the same deadlines (with identical count), the bucket stays collapsed as intended. However, if the user collapses a bucket and then adds a new deadline in the DeadlineForm (which updates the cache via `invalidateQueries`), the count might not change for that bucket, keeping it collapsed — or if it does change, it re-opens. The intent of "never hide filtered results behind a collapsed bucket" is correct, but the dependency on `deadlines.length` rather than `deadlines` identity means the effect does not fire when the deadline objects change but the count stays the same (e.g., an edit that changes a deadline date within the same bucket). This is a minor logical gap rather than a data-loss issue.

**Suggestion:** Use `deadlines` array reference as the dependency (or a stable key derived from IDs) so any content change triggers the re-open:

```tsx
useEffect(() => {
  setIsOpen(true)
}, [deadlines])  // reference changes on any filter/refetch, not just length change
```

---

### IN-03: `listDistinctCaseLabels` queries deleted/completed-deadline labels — combobox may show stale case names

**File:** `src/server/queries.ts:46-54`

**Issue:** `listDistinctCaseLabels` returns all distinct `caseLabel` values from the `deadlines` table with no filter on `completedAt`. Once Phase 4 adds the completed-toggle, case labels for cases where all deadlines are completed will still appear in the combobox. A user who completed all work on "Smith v. Jones" and removed those deadlines would never see it in the combobox, but a user with only completed deadlines for a case would. This is a forward-compatibility concern for Phase 4, not a Phase 3 bug.

**Suggestion:** No immediate fix needed for Phase 3. For Phase 4, add `WHERE completedAt IS NULL` to the `listDistinctCaseLabels` query to keep the combobox current with active work:

```typescript
export function listDistinctCaseLabels(): string[] {
  return db
    .selectDistinct({ label: deadlines.caseLabel })
    .from(deadlines)
    .where(isNull(deadlines.completedAt))  // only active deadlines
    .orderBy(deadlines.caseLabel)
    .all()
    .map(r => r.label)
    .filter(l => l.length > 0)
}
```

---

_Reviewed: 2026-05-23_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
